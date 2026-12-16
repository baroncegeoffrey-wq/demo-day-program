"use client";
// Étalonne chaque image d'un clip sur la carte graphique (WebGL) : correction, couleurs du style, netteté, halo, grain.
// Utilisé par le montage serveur. Les filtres CSS ou SVG sur une image 1080 × 1920 y font des carreaux : on s'en passe.
//
// Exemple avec Léa : son plan de bougies sombre passe ici, image par image. Il ressort éclairci, avec un halo
// autour des flammes. Si WebGL manque, le clip d'origine reste affiché tel quel.

import { useCallback, useEffect, useRef } from "react";
import { Img, OffthreadVideo, useCurrentFrame } from "remotion";
import { courbesImage, type Correction, type ImageDetail } from "../../../supabase/functions/_shared/montage";

const SOMMETS = `#version 300 es
in vec2 p; out vec2 uv;
void main() { uv = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`;

const COMMUN = `#version 300 es
precision highp float;
in vec2 uv; out vec4 sortie;
uniform sampler2D clip, courbes;
uniform vec2 centre, cadre, pixel;      // part du clip gardée (recadrage), taille d'un pixel de sortie
vec3 courbe(vec3 c) {
  vec3 x = (clamp(c, 0., 1.) * 32. + .5) / 33.;
  return vec3(texture(courbes, vec2(x.r, .5)).r, texture(courbes, vec2(x.g, .5)).g, texture(courbes, vec2(x.b, .5)).b);
}
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
`;

// 1er passage, en tout petit (108 de large, à partir du clip déjà réduit et recadré) : les zones claires débordent autour d'elles. Flou et rapide.
const HALO = COMMUN + `
uniform sampler2D reduit;
void main() {
  vec2 q = vec2(uv.x, 1. - uv.y);
  vec3 h = vec3(0.); float poids = 0.;
  for (int i = 0; i < 32; i++) {
    float r = sqrt((float(i) + .5) / 32.), a = float(i) * 2.39996;
    vec3 s = courbe(texture(reduit, q + vec2(cos(a) * pixel.x, sin(a) * pixel.y) * r * 200.).rgb);
    float w = exp(-2.2 * r * r);
    h += s * smoothstep(.5, .95, lum(s)) * w; poids += w;
  }
  sortie = vec4(h / poids, 1.);
}`;

// 2e passage, en pleine taille : netteté, couleurs, halo, grain
const COULEURS = COMMUN + `
uniform sampler2D lueur;
uniform float saturation, halo, grain, graine;
float hasard(vec2 q) { vec3 a = fract(vec3(q.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
void main() {
  vec2 q = centre + (uv - .5) * cadre;
  vec2 d = pixel * cadre * 1.5;
  vec3 c = texture(clip, q).rgb;
  // Netteté : on accentue la différence avec les pixels voisins, sans dépasser (pas de liseré blanc)
  vec3 voisins = (texture(clip, q + d).rgb + texture(clip, q - d).rgb) * .5;
  c = courbe(c + clamp((c - voisins) * .6, -.05, .05));
  c = 1. - (1. - c) * (1. - texture(lueur, uv).rgb * halo * (1. - .85 * lum(c)));
  c = mix(vec3(lum(c)), c, saturation);
  // Grain : surtout dans les tons moyens, il change à chaque image
  float g = hasard(floor(uv / pixel / 2.) + graine * 17.) - .5;
  c += g * grain * 4. * lum(c) * (1. - lum(c));
  sortie = vec4(clamp(c, 0., 1.), 1.);
}`;

const LH = 108, HH = 192; // taille du halo

type Uniforme = (nom: string) => WebGLUniformLocation | null;
interface Atelier { gl: WebGL2RenderingContext; halo: { prog: WebGLProgram; u: Uniforme }; couleurs: { prog: WebGLProgram; u: Uniforme }; cadreHalo: WebGLFramebuffer; petit: CanvasRenderingContext2D }

function programme(gl: WebGL2RenderingContext, fragments: string) {
  const prog = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, SOMMETS], [gl.FRAGMENT_SHADER, fragments]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, code); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    gl.attachShader(prog, s);
  }
  gl.bindAttribLocation(prog, 0, "p");
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "programme");
  const u: Uniforme = (nom) => gl.getUniformLocation(prog, nom);
  gl.useProgram(prog);
  gl.uniform1i(u("clip"), 0); gl.uniform1i(u("courbes"), 1); gl.uniform1i(u("lueur"), 2); gl.uniform1i(u("reduit"), 3);
  return { prog, u };
}

// Quatre textures : 0 = l'image du clip, 1 = les courbes de couleur, 2 = le halo, 3 = le clip réduit
function ouvrir(toile: HTMLCanvasElement): Atelier | null {
  const gl = toile.getContext("webgl2", { preserveDrawingBuffer: true, alpha: false, antialias: false });
  if (!gl) return null;
  try {
    const halo = programme(gl, HALO), couleurs = programme(gl, COULEURS);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    let lueur: WebGLTexture | null = null;
    for (const unite of [0, 1, 3, 2]) {
      lueur = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unite); gl.bindTexture(gl.TEXTURE_2D, lueur);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, LH, HH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const cadreHalo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, cadreHalo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, lueur, 0);
    const reduit = document.createElement("canvas");
    reduit.width = LH; reduit.height = HH;
    const petit = reduit.getContext("2d");
    if (!petit) return null;
    petit.imageSmoothingQuality = "medium";
    return { gl, halo, couleurs, cadreHalo, petit };
  } catch (e) {
    console.warn("Étalonnage impossible, on garde l'image d'origine :", e);
    return null;
  }
}

export interface ReglageImage { correction: Correction; image: ImageDetail | null; halo: number; grain: number; gris?: boolean }

const plein: React.CSSProperties = { width: "100%", height: "100%", objectFit: "cover" };

// Affiche le clip et dessine chacune de ses images, étalonnée, sur la toile
export function ImageEtalonnee({ reglage, largeur, hauteur, filtre, recadrage, type, src, debut, vitesse, volume }: {
  reglage: ReglageImage; largeur: number; hauteur: number; filtre?: string; recadrage?: { x: number; y: number; force: number } | null;
  type: "video" | "photo"; src: string; debut?: number; vitesse: number; volume: number; // debut : en images
}) {
  const toile = useRef<HTMLCanvasElement>(null);
  const atelier = useRef<Atelier | null>(null);
  const f = useCurrentFrame();
  const courant = useRef({ f, reglage, recadrage });
  useEffect(() => { courant.current = { f, reglage, recadrage }; });
  useEffect(() => () => { atelier.current?.gl.getExtension("WEBGL_lose_context")?.loseContext(); atelier.current = null; }, []);

  // Toujours la même fonction : Remotion rechargerait l'image si elle changeait
  const dessiner = useCallback((source: CanvasImageSource) => {
    const t = toile.current;
    if (!t) return;
    const a = atelier.current ?? (atelier.current = ouvrir(t));
    if (!a) return;
    const { gl, halo, couleurs, cadreHalo, petit } = a;
    const s = source as HTMLImageElement & HTMLVideoElement;
    const l = s.naturalWidth || s.videoWidth || s.width, h = s.naturalHeight || s.videoHeight || s.height;
    if (!l || !h) return;
    const { reglage: r, f: image, recadrage: z } = courant.current;
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source as TexImageSource);
    const [cr, cv, cb] = courbesImage(r.correction, r.image);
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 33, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
      new Uint8Array(cr.flatMap((x, i) => [x, cv[i], cb[i], 1].map((y) => Math.round(y * 255)))));
    const rapport = (l / h) / (largeur / hauteur); // comme objectFit: cover
    // La part du clip qu'on garde (cw × ch) et son centre ; un zoom en garde moins, sans sortir de l'image
    const force = z?.force ?? 1, pw = rapport > 1 ? 1 / rapport : 1, ph = rapport > 1 ? 1 : rapport;
    const cw = pw / force, ch = ph / force;
    const tenir = (c: number, p: number, w: number) => Math.min(0.5 + p / 2 - w / 2, Math.max(0.5 - p / 2 + w / 2, 0.5 + (c - 0.5) * p));
    const cx = z ? tenir(z.x, pw, cw) : 0.5, cy = z ? tenir(z.y, ph, ch) : 0.5;
    if (r.halo > 0) {
      petit.drawImage(source, (cx - cw / 2) * l, (cy - ch / 2) * h, cw * l, ch * h, 0, 0, LH, HH);
      gl.activeTexture(gl.TEXTURE3);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, petit.canvas);
    }
    for (const { prog, u } of r.halo > 0 ? [halo, couleurs] : [couleurs]) {
      const final = prog === couleurs.prog;
      gl.bindFramebuffer(gl.FRAMEBUFFER, final ? null : cadreHalo);
      gl.viewport(0, 0, final ? largeur : LH, final ? hauteur : HH);
      gl.useProgram(prog);
      gl.uniform2f(u("centre"), cx, cy);
      gl.uniform2f(u("cadre"), cw, ch);
      gl.uniform2f(u("pixel"), 1 / largeur, 1 / hauteur);
      if (final) {
        gl.uniform1f(u("saturation"), r.gris ? 0 : r.image?.saturation ?? 1);
        gl.uniform1f(u("halo"), r.halo); gl.uniform1f(u("grain"), r.grain); gl.uniform1f(u("graine"), image % 97);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.finish();
    t.style.visibility = "visible";
    if (s.style) s.style.visibility = "hidden"; // inutile de dessiner aussi l'original, caché dessous
  }, [largeur, hauteur]);

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      {type === "photo"
        ? <Img src={src} crossOrigin="anonymous" onImageFrame={dessiner} style={plein} />
        : <OffthreadVideo src={src} onVideoFrame={dessiner} style={plein} trimBefore={debut} playbackRate={vitesse} muted={volume === 0} volume={volume} />}
      <canvas ref={toile} width={largeur} height={hauteur} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", visibility: "hidden", filter: filtre }} />
    </div>
  );
}
