import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { validarFotoPerfil } from '@/lib/fotoPerfil';

describe('fotoPerfil.ts', () => {
  it('aceita URLs HTTPS e data URIs de imagem seguros, e bloqueia XSS/SVG/esquemas inválidos', () => {
    assert.equal(
      validarFotoPerfil('data:image/jpeg;base64,/9j/4AAQSkZJRg=='),
      'data:image/jpeg;base64,/9j/4AAQSkZJRg=='
    );
    assert.equal(
      validarFotoPerfil('https://lh3.googleusercontent.com/a/avatar'),
      'https://lh3.googleusercontent.com/a/avatar'
    );
    assert.equal(validarFotoPerfil('file:///data/user/0/foto.jpg'), 'file:///data/user/0/foto.jpg');
    assert.equal(validarFotoPerfil('javascript:alert(1)'), undefined);
    assert.equal(validarFotoPerfil('data:image/svg+xml;base64,PHN2Zz4='), undefined);
    assert.equal(validarFotoPerfil('data:text/html;base64,PGh0bWw+'), undefined);
    assert.equal(validarFotoPerfil('http://inseguro.com/foto.jpg'), undefined);
    assert.equal(validarFotoPerfil('   '), undefined);
  });
});
