'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'gas', 'Index.html'), 'utf8');

test('workspace motion is implemented with lightweight CSS, not a runtime animation library', () => {
  assert.match(html, /Lightweight motion system: CSS-only/);
  assert.match(html, /@keyframes btos-page-in/);
  assert.match(html, /@keyframes btos-modal-in/);
  assert.match(html, /@keyframes btos-toast-in/);
  assert.doesNotMatch(html, /<script[^>]+src=["'][^"']*(?:gsap|anime\.js|motion\.js|framer-motion)/i);
});

test('page content receives the entrance class through the shared renderer', () => {
  assert.match(html, /function setContent\(html\)\{const el=\$\('#content'\);el\.classList\.remove\('page-enter'\);el\.innerHTML=html;el\.classList\.add\('page-enter'\);\}/);
});

test('motion honours reduced-motion preferences', () => {
  assert.match(html, /@media\(prefers-reduced-motion:reduce\)[\s\S]*?animation:none!important/);
});

test('motion is restricted to compositor-friendly transforms and opacity for entrances', () => {
  assert.match(html, /from\{opacity:0;transform:translate3d\(0,9px,0\)\}to\{opacity:1;transform:translate3d\(0,0,0\)\}/);
  assert.doesNotMatch(html, /@keyframes btos-page-in\{[^}]*\b(?:width|height|top|left|margin|padding):/);
});
