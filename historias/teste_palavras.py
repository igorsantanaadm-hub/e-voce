"""Testes do alinhamento da legenda (só Python puro: sem Pillow, sem Whisper, sem internet). Chamado pelo robo/teste.js."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from palavras import alinhar

# "duzentos" ouvido como "200": fica no mesmo pedaço do áudio, com o texto do roteiro
r = alinhar("Vendi por duzentos reais!", [("Vendi", 0.1, 0.4), ("por", 0.4, 0.6), ("200", 0.6, 1.1), ("reais", 1.1, 1.5)], 0.1, 1.5)
assert [x[2] for x in r] == ["Vendi", "por", "duzentos", "reais!"] and r[2][:2] == [0.6, 1.1], r
# palavra esticada para dentro da pausa só acende quando a voz volta
r = alinhar("Sim! Mas você", [("Sim", 0.0, 0.5), ("Mas", 0.9, 1.9), ("você", 1.9, 2.2)], 0.0, 2.2, [(0.6, 1.7)])
assert r[1][0] == 1.7 and r[0][1] == 0.5, r
# palavras que ele não ouviu ficam entre as vizinhas, sempre em ordem
r = alinhar("Eu ia lá buscar ontem", [("Eu", 0.0, 0.2), ("buscar", 0.2, 0.6), ("ontem", 0.6, 1.0)], 0.0, 1.0)
assert len(r) == 5 and all(a[0] < b[0] for a, b in zip(r, r[1:])), r
# ouviu outra coisa: não confia
assert alinhar("Quem está errado?", [("banana", 0, 1)], 0, 1) is None
assert alinhar("Quem está errado?", [], 0, 1) is None
print("ok")
