#!/usr/bin/env bash
# 📦 Instala as dependências do package-lock.json SEM o npm (14/12/2026).
# Por quê: no servidor do GitHub o npm (ci/test) às vezes congela a máquina inteira e a rodada fica presa até o
# tempo estourar. Aqui é só curl + tar: baixa cada pacote do endereço gravado no package-lock.json, confere a
# assinatura (sha512, "integrity") e descompacta em node_modules/. Se algo der errado, o workflow tenta o npm.
# Rodar: bash ferramentas/instalar.sh
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -f node_modules/js-yaml/package.json ]; then echo "dependências já estão aqui (cache)"; exit 0; fi
tmp=$(mktemp -d)
node -e '
const l = require("./package-lock.json");
for (const [pasta, p] of Object.entries(l.packages || {}))
  if (pasta && p.resolved && p.integrity) console.log(pasta, p.resolved, p.integrity);
' > "$tmp/lista"
[ -s "$tmp/lista" ] || { echo "package-lock.json sem pacotes"; exit 1; }
while read -r pasta url integridade; do
  curl -fsSL --retry 3 --max-time 120 "$url" -o "$tmp/pacote.tgz"
  obtida="sha512-$(openssl dgst -sha512 -binary "$tmp/pacote.tgz" | base64 | tr -d '\n')"
  if [ "$obtida" != "$integridade" ]; then echo "assinatura não confere: $pasta"; rm -rf node_modules; exit 1; fi
  mkdir -p "$pasta"
  tar xzf "$tmp/pacote.tgz" --strip-components=1 -C "$pasta"
  echo "ok $pasta"
done < "$tmp/lista"
rm -rf "$tmp"
