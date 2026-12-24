import { boardSize, colorOf, pieceAt } from "../../../rules/index.ts";
import type { BoardSquares, Piece } from "../../../rules/index.ts";
import type { BoardDrawing } from "../canvas";
import { orient, squareCenter } from "../geometry";
import type { BoardPoint } from "../geometry";
import { buildModels } from "./models";

function requireResource<T>(resource: T | null): T {
  if (!resource) throw new Error("Cannot initialize the 3D chessboard.");
  return resource;
}

const vertex = `#version 300 es
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
uniform vec2 camera;
uniform vec3 placement;
out vec3 local;
out vec3 surface;
void main() {
  local = position;
  surface = normal;
  vec3 p = position * placement.z + vec3(placement.x, 0., placement.y);
  float up = p.y * camera.y - p.z * camera.x;
  float depth = dot(p.yz, camera);
  gl_Position = vec4(p.x / 4., up / 4., -depth / 8., 1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 local;
in vec3 surface;
uniform vec2 camera;
uniform vec4 material;
uniform bool bishop;
uniform bool knight;
uniform int shard;
out vec4 color;
void main() {
  if (bishop && local.y > .695 && abs(local.x - (local.y - .77) * .86) < .024) discard;
  if (shard >= 0) {
    int band = int(clamp((local.y + local.x * .27) * 3.6, 0., 2.));
    if (band * 2 + int(local.x > local.z * .37) != shard) discard;
  }
  vec3 n = normalize(surface);
  vec3 eye = vec3(0., camera);
  vec3 key = normalize(vec3(-.72, .89, .34));
  vec3 reflected = reflect(-eye, n);
  float diffuse = max(dot(n, key), 0.);
  float rim = pow(1. - max(0., dot(n, eye)), 3.);
  float softbox = pow(max(dot(reflected, key), 0.), 18.);
  float bounce = smoothstep(.5, 1., dot(reflected, normalize(vec3(.8,.35,-.65))));
  vec3 lit = material.rgb * (.47 + .22*n.y + .45*diffuse);
  lit += vec3(.98,.97,1.) * (.12*softbox + .06*bounce + .05*rim) * material.r;
  lit += vec3(.34,.37,.41) * (softbox + .61*bounce + .72*rim) * (1.1 - material.r);
  float skylight = smoothstep(.5, 1., n.y) * smoothstep(.25, .75, local.y);
  lit += vec3(.14,.16,.19) * skylight * (1. - material.r);
  if (local.y > .08 && local.y < .097) lit *= .73;
  if (knight && local.y > .25) {
    vec2 eyeOffset = local.xy - vec2(-.18, .776);
    eyeOffset.y -= .44 * eyeOffset.x;
    float eyeDistance = length(eyeOffset * vec2(1., 1.32));
    float nostril = length(local.xy - vec2(-.351, .582));
    lit *= mix(.13, 1., smoothstep(.019, .027, min(eyeDistance, nostril * 1.4)));
    lit += .48 * (1. - smoothstep(.003, .009, length(eyeOffset + vec2(.007, -.006))));
    // Fan the grooves around the crest, fading into the shoulder.
    vec2 crest = local.xy - vec2(-.12, .48);
    float mane = smoothstep(.304, .344, length(crest)) * smoothstep(.31, .48, local.y);
    if (local.x > -.061 && mane > 0.) {
      float ridge = cos(atan(crest.y, crest.x) * 28.);
      lit *= 1. - mane * (.16 + .32 * smoothstep(.25, .97, ridge));
    }
  }
  if (dot(n, eye) < 0.) lit = material.rgb * .26;
  color = vec4(lit, material.a);
}`;

function makeProgram(gl: WebGL2RenderingContext) {
  const program = requireResource(gl.createProgram());
  function attach(type: number, source: string) {
    const shader = requireResource(gl.createShader(type));
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, vertex);
  attach(gl.FRAGMENT_SHADER, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const logs = gl.getAttachedShaders(program)?.map(shader => gl.getShaderInfoLog(shader));
    throw new Error(`Cannot link chess shaders: ${gl.getProgramInfoLog(program)} ${logs}`);
  }
  return program;
}

function rgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function layer() {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  return canvas;
}

function resize(canvas: HTMLCanvasElement, size: number) {
  if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
}

function bevel(context: CanvasRenderingContext2D, step: number) {
  context.resetTransform();
  const width = Math.max(1, Math.round(step / 100));
  for (let i = 0; i < boardSize; i++) {
    const edge = i * step;
    context.fillStyle = "#ffffff28";
    context.fillRect(edge, 0, width, context.canvas.height);
    context.fillRect(0, edge, context.canvas.width, width);
    context.fillStyle = "#00000029";
    context.fillRect(edge + step - width, 0, width, context.canvas.height);
    context.fillRect(0, edge + step - width, context.canvas.width, width);
  }
}

export type Scene = ReturnType<typeof createScene>;

export function createScene(onLoss: () => void) {
  const pieces = layer();
  pieces.dataset.pieces = "";
  const overlay = layer();
  const labels = requireResource(overlay.getContext("2d"));
  const gl = requireResource(pieces.getContext("webgl2", { antialias: true, powerPreference: "low-power" }));
  const program = makeProgram(gl);
  const buffer = requireResource(gl.createBuffer());
  const elements = requireResource(gl.createBuffer());
  const { vertices, indices, ranges } = buildModels();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  for (const index of [0, 1]) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, 3, gl.FLOAT, false, 24, index * 12);
  }
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const camera = gl.getUniformLocation(program, "camera");
  const material = gl.getUniformLocation(program, "material");
  const placement = gl.getUniformLocation(program, "placement");
  const knight = gl.getUniformLocation(program, "knight");
  const bishop = gl.getUniformLocation(program, "bishop");
  const shard = gl.getUniformLocation(program, "shard");
  pieces.addEventListener("webglcontextlost", onLoss);

  function foreground(size: number, drawing: BoardDrawing) {
    const visible = drawing.coordinates === "all" || drawing.preview || drawing.promotion;
    overlay.style.display = visible ? "" : "none";
    if (!visible) return;
    resize(overlay, size);
    labels.resetTransform();
    labels.clearRect(0, 0, size, size);
    return labels;
  }

  function draw(context: CanvasRenderingContext2D, squares: BoardSquares | null, drawing: BoardDrawing, angle: number) {
    const size = context.canvas.width;
    const step = size / boardSize;
    resize(pieces, size);
    gl.viewport(0, 0, size, size);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(camera, Math.cos(angle), Math.sin(angle));
    bevel(context, step);

    const colors = { white: rgb(drawing.palette.white.fill), black: rgb(drawing.palette.black.fill) };
    function pieceAtPoint(piece: Piece, point: BoardPoint, scale = 1, opacity = 1, progress = 0) {
      const kind = piece.toUpperCase();
      const mesh = ranges.get(kind);
      if (!mesh) throw new Error("Missing model for " + piece);
      const { x, y } = point;
      const modelScale = .91 * scale * drawing.pieceScale;
      const radius = (kind === "P" ? .265 : .327) * modelScale;
      context.setTransform(step * radius, 0, 0, step * radius, x * step, y * step);
      const shadow = context.createRadialGradient(0, 0, .7, .28, .12, 1.49);
      shadow.addColorStop(0, "#000000b0");
      shadow.addColorStop(.4, "#00000043");
      shadow.addColorStop(1, "#00000000");
      context.fillStyle = shadow;
      context.globalAlpha = opacity * (1 - progress);
      context.fillRect(-2, -2, 4.1, 4);
      context.globalAlpha = 1;

      gl.uniform4f(material, ...colors[colorOf(piece)], opacity * (1 - progress ** 2));
      gl.uniform1i(knight, kind === "N" ? 1 : 0);
      gl.uniform1i(bishop, kind === "B" ? 1 : 0);
      // The slit in a bishop and the cuts in a capture expose the inside faces.
      if (kind === "B" || progress) gl.disable(gl.CULL_FACE);
      else gl.enable(gl.CULL_FACE);
      if (!progress) {
        gl.uniform1i(shard, -1);
        gl.uniform3f(placement, x - 4, y - 4, modelScale);
        gl.drawElements(gl.TRIANGLE_STRIP, mesh.count, gl.UNSIGNED_SHORT, mesh.first * 2);
        return;
      }

      const travel = 1 - (1 - progress) ** 2;
      for (let part = 0; part < 6; part++) {
        const dx = (part % 2 ? 1 : -1) * (.28 + .24 * Math.sin(part * 4)) * travel;
        const dy = .6 * progress ** 2 - (.43 + .35 * Math.cos(part * 5)) * travel;
        gl.uniform1i(shard, part);
        gl.uniform3f(placement, x - 4 + dx, y - 4 + dy, modelScale * (1 - .63 * travel));
        gl.drawElements(gl.TRIANGLE_STRIP, mesh.count, gl.UNSIGNED_SHORT, mesh.first * 2);
      }
    }

    if (squares) {
      for (let i = 0; i < boardSize ** 2; i++) {
        const piece = pieceAt(squares, i);
        if (!piece || drawing.movingPieces.some(moving => moving.hiddenSquare === i)) continue;
        pieceAtPoint(piece, squareCenter(orient(i, drawing.flipped)));
      }
    }
    if (drawing.impact) {
      const { piece, square, progress } = drawing.impact;
      pieceAtPoint(piece, squareCenter(orient(square, drawing.flipped)), 1, 1, Math.max(progress, 0));
    }
    // Keep a dragged piece visible while crossing an occupied square.
    if (drawing.movingPieces.length) gl.clear(gl.DEPTH_BUFFER_BIT);
    for (const moving of drawing.movingPieces) {
      pieceAtPoint(moving.piece, moving.position, moving.scale, moving.opacity);
    }
    context.resetTransform();
  }

  function dispose() {
    pieces.removeEventListener("webglcontextlost", onLoss);
    gl.deleteBuffer(buffer);
    gl.deleteBuffer(elements);
    gl.deleteProgram(program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  return { draw, pieces, overlay, foreground, dispose };
}
