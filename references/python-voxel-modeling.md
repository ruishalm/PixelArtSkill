# Python → JSON Voxel Modeling Template

> Reference for the `pixel-art-3d` skill. Read [`../SKILL.md`](../SKILL.md) first; the mandatory rules there take precedence.

### Template Oficial Python -> JSON de Modelagem Voxel

Todo novo asset (móvel, prop, árvore, personagem) deve ser gerado em Python para JSON seguindo esta estrutura exata:

- **Convenção de Eixos da Fatia (`slices[z][y][x]`)**:
  - `z = 0`: base / chão; `z = count - 1`: topo.
  - `y = 0`: **TRASEIRA (Back)** do modelo.
  - `y = H - 1`: **FRENTE (Front)** do modelo (portas, gavetas, puxadores, rostos, telas).
  - `x = 0 .. W - 1`: esquerda para direita.
- **Paleta Base-36**:
  - Suporta índices `'0'..'9'` e `'a'..'z'` (até 36 cores por objeto; no JS decodifique cada caractere com `parseInt(ch, 36)`).
  - Índice `'0'` é **sempre transparente** (`'rgba(0,0,0,0)'`).
- **Schema JSON Padrão**:
  ```json
  {
    "palette": ["rgba(0,0,0,0)", "#381F12", "#5C361E", "#9E6740"],
    "slices": [
      ["0000", "0110", "0220", "0330"]
    ]
  }
  ```
- **AVISO CRÍTICO DE FORMATAÇÃO**: **NUNCA** concatene todas as linhas `y` de uma fatia em uma única string plana! Cada fatia `slices[z]` DEVE ser uma lista de `H` strings, cada uma de comprimento exatamente `W` (`list[list[str]]`).

```python
import json

BASE36_CHARS = "0123456789abcdefghijklmnopqrstuvwxyz"

def encode_val(v: int) -> str:
    if not (0 <= v < 36):
        raise ValueError(f"Voxel index out of base-36 range (0..35): {v}")
    return BASE36_CHARS[v]

def make_grid(w: int, h: int, fill: int = 0) -> list[list[int]]:
    return [[fill for _ in range(w)] for _ in range(h)]

def fill_box(
    slices: list[list[list[int]]],
    x0: int, x1: int,
    y0: int, y1: int,
    z0: int, z1: int,
    val: int
) -> None:
    """Preenche um paralelepípedo inclusivo/exclusivo [x0,x1) x [y0,y1) x [z0,z1) com segurança de bordas."""
    d_z = len(slices)
    if d_z == 0:
        return
    h, w = len(slices[0]), len(slices[0][0])
    for z in range(max(0, z0), min(d_z, z1)):
        grid = slices[z]
        for y in range(max(0, y0), min(h, y1)):
            for x in range(max(0, x0), min(w, x1)):
                grid[y][x] = val

def to_strings(slices: list[list[list[int]]]) -> list[list[str]]:
    """Converte slices[z][y][x] em list[list[str]].
    NUNCA concatene todas as linhas de uma fatia em uma única string:
    cada fatia slices[z] DEVE ser uma lista de H strings de comprimento W.
    """
    return [
        [''.join(encode_val(v) for v in row) for row in s]
        for s in slices
    ]

# Exemplo de uso:
# W, H, D = 24, 16, 12
# slices = [make_grid(W, H, 0) for _ in range(D)]
# fill_box(slices, 2, 22, 0, 14, 0, 10, 1)  # Corpo traseiro (y=0..13)
# fill_box(slices, 4, 20, 14, 16, 2, 8, 2)  # Frente detalhada (y=H-2..H-1)
# asset = { "palette": ["rgba(0,0,0,0)", "#5C361E", "#9E6740"], "slices": to_strings(slices) }
```
