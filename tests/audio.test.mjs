import { test } from "node:test";
import assert from "node:assert/strict";
import { audioDeFila, picosDe, tiempo, tiempoLeido, tipoAudio, validarAudio } from "../lib/audio/rules.ts";

test("tiempo y lectura", () => {
  assert.equal(tiempo(45.4), "0:45");
  assert.equal(tiempo(75), "1:15");
  assert.equal(tiempo(0), "0:00");
  assert.equal(tiempo(NaN), "0:00");
  assert.equal(tiempoLeido(12.9, 45.4), "12 s de 45 s");
  assert.equal(tiempoLeido(61, 75), "1 min 1 s de 1 min 15 s");
});

test("tipo de audio por sus bytes", () => {
  const b = (...x) => new Uint8Array([...x, ...Array(12).fill(0)]);
  assert.deepEqual(tipoAudio(b(0x49, 0x44, 0x33)), { ext: "mp3", type: "audio/mpeg" });
  assert.deepEqual(tipoAudio(b(0xff, 0xfb)), { ext: "mp3", type: "audio/mpeg" });
  assert.deepEqual(tipoAudio(new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0, 0, 0, 0])), { ext: "m4a", type: "audio/mp4" });
  assert.equal(tipoAudio(b(0x89, 0x50, 0x4e, 0x47)), null);
  assert.equal(tipoAudio(new Uint8Array([0x49, 0x44])), null);
});

test("picos: n barras entre 8 y 100", () => {
  const ondas = Array.from({ length: 10000 }, (_, i) => Math.sin(i / 50) * (i < 5000 ? 0.2 : 0.9));
  const p = picosDe(ondas, 56);
  assert.equal(p.length, 56);
  assert.ok(p.every((x) => x >= 8 && x <= 100));
  assert.ok(p[50] > p[5]);
  assert.deepEqual(picosDe([], 56), []);
});

test("validar lo que manda el panel", () => {
  const picos = JSON.stringify(Array(56).fill(50));
  assert.deepEqual(validarAudio({ segundos: "45.43", picos, texto: "  Hola\r\nRafa  " }), { ok: true, segundos: 45.4, picos: Array(56).fill(50), texto: "Hola\nRafa" });
  assert.equal(validarAudio({ segundos: "45", picos, texto: "" }).texto, null);
  assert.equal(validarAudio({ segundos: "1", picos, texto: "" }).ok, false);
  assert.equal(validarAudio({ segundos: "abc", picos, texto: "" }).ok, false);
  assert.equal(validarAudio({ segundos: "45", picos: "[1,2]", texto: "" }).ok, false);
  assert.equal(validarAudio({ segundos: "45", picos: JSON.stringify(Array(56).fill(101)), texto: "" }).ok, false);
  assert.equal(validarAudio({ segundos: "45", picos: "no", texto: "" }).ok, false);
  assert.equal(validarAudio({ segundos: "45", picos, texto: "x".repeat(3001) }).ok, false);
});

test("audio de la fila de la base", () => {
  assert.equal(audioDeFila({}), null);
  assert.equal(audioDeFila({ audio_url: "/audio/vinos/a.mp3", audio_segundos: null }), null);
  assert.equal(audioDeFila({ audio_url: "javascript:alert(1)", audio_segundos: 4 }), null);
  const a = audioDeFila({ audio_url: "/audio/vinos/a.mp3", audio_segundos: "45.4", audio_picos: null, audio_texto: " " });
  assert.equal(a.segundos, 45.4);
  assert.equal(a.picos.length, 56);
  assert.equal(a.texto, null);
  assert.deepEqual(audioDeFila({ audio_url: "https://x.supabase.co/a.mp3", audio_segundos: 10, audio_picos: [1, 2, 3, 4, 5, 6, 7, 200], audio_texto: "Hola" }).picos, [1, 2, 3, 4, 5, 6, 7, 100]);
});
