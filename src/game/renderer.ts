// WebGL2 indexed-colour renderer.
// Every image (town, interiors, sprite frames) is an R8UI texture of palette indices.
// One 256x1 RGBA palette texture is shared; animation = rewriting that texture (≈1 KB per tick).

const VS = `#version 300 es
in vec2 a_pos;
uniform vec4 u_rect;   // x, y, w, h in scene pixels
uniform vec4 u_view;   // camX, camY, viewW, viewH in scene pixels
uniform float u_flip;
out vec2 v_uv;
void main() {
  vec2 p = u_rect.xy + a_pos * u_rect.zw;
  vec2 ndc = (p - u_view.xy) / u_view.zw * 2.0 - 1.0;
  gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
  v_uv = vec2(u_flip > 0.5 ? 1.0 - a_pos.x : a_pos.x, a_pos.y);
}`;

const FS = `#version 300 es
precision highp float;
precision highp usampler2D;
uniform usampler2D u_img;
uniform sampler2D u_pal;
uniform vec2 u_size;
uniform uint u_transparent;
in vec2 v_uv;
out vec4 o;
void main() {
  ivec2 t = ivec2(min(floor(v_uv * u_size), u_size - 1.0));
  uint i = texelFetch(u_img, t, 0).r;
  if (i == u_transparent) discard;
  o = texelFetch(u_pal, ivec2(int(i), 0), 0);
}`;

export type Tex = { tex: WebGLTexture; w: number; h: number };

export class Renderer {
  gl: WebGL2RenderingContext;
  prog: WebGLProgram;
  palTex: WebGLTexture;
  palData = new Uint8Array(256 * 4);
  loc: Record<string, WebGLUniformLocation | null> = {};
  transparent = 255;
  view = { x: 0, y: 0, w: 240, h: 160 };

  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
    this.prog = p;
    gl.useProgram(p);
    for (const n of ['u_rect', 'u_view', 'u_flip', 'u_img', 'u_pal', 'u_size', 'u_transparent']) this.loc[n] = gl.getUniformLocation(p, n);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(p, 'a_pos');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    this.palTex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.palTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.palData);
    gl.uniform1i(this.loc.u_pal, 1);
    gl.uniform1i(this.loc.u_img, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  texture(data: Uint8Array, w: number, h: number): Tex {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8UI, w, h, 0, gl.RED_INTEGER, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { tex, w, h };
  }

  /** Replace a texture's pixels in place (same size); used by the world-model dream every frame. */
  update(t: Tex, data: Uint8Array) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, t.w, t.h, gl.RED_INTEGER, gl.UNSIGNED_BYTE, data);
  }

  setPalette(keys: string[], colors: Record<string, string>) {
    const d = this.palData;
    keys.forEach((k, i) => {
      const hex = colors[k] || '#ff00ff';
      d[i * 4] = parseInt(hex.slice(1, 3), 16);
      d[i * 4 + 1] = parseInt(hex.slice(3, 5), 16);
      d[i * 4 + 2] = parseInt(hex.slice(5, 7), 16);
      d[i * 4 + 3] = hex.length > 7 ? parseInt(hex.slice(7, 9), 16) : 255;
    });
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.palTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, d);
  }

  resize(cssW: number, cssH: number, scale: number) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.canvas.style.width = cssW + 'px';
    this.canvas.style.height = cssH + 'px';
    this.view.w = cssW / scale;
    this.view.h = cssH / scale;
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  begin(camX: number, camY: number, bg: [number, number, number]) {
    const gl = this.gl;
    this.view.x = camX;
    this.view.y = camY;
    gl.clearColor(bg[0] / 255, bg[1] / 255, bg[2] / 255, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.uniform4f(this.loc.u_view, this.view.x, this.view.y, this.view.w, this.view.h);
    gl.uniform1ui(this.loc.u_transparent, this.transparent);
  }

  draw(t: Tex, x: number, y: number, flip = false) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.uniform4f(this.loc.u_rect, Math.round(x), Math.round(y), t.w, t.h);
    gl.uniform2f(this.loc.u_size, t.w, t.h);
    gl.uniform1f(this.loc.u_flip, flip ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }
}
