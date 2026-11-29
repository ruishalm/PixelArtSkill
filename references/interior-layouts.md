# Interior Room Layouts (Living Room L-Shape / Center-TV)

> Reference for the `pixel-art-3d` skill. Read [`../SKILL.md`](../SKILL.md) first; the mandatory rules there take precedence.

### Living Room L-Shape Layout & Wall Furniture Rule
1. **Parede Norte (Frente para o Sul / Câmera)**:
   - Móveis retos encostados: Estante de Livros (selfAngle = 0) e TV Rack Retrô (selfAngle = 0).
   - A tela azul e as prateleiras ficam 100% visíveis e voltadas para o interior do cômodo e para a câmera.
2. **Parede Leste (Frente para o Oeste / Interior)**:
   - Sofá Aconchegante encostado sob a janela do jardim (selfAngle = Math.PI / 2).
   - O assento, almofadas e manta ficam voltados para dentro da sala e em direção à TV.
3. **Centro & Tapete 3D**:
   - Mesinha de centro posicionada em frente ao sofá com xícara de café e livro aberto.
   - Tapete Escandinavo em coordenadas 3D de mundo travado exatamente sob a mesinha e os pés do sofá.
4. **Plaquinhas Rústicas sobre os Batentes**:
   - Cada porta de transição possui uma plaquinha artesanal de madeira nobre sobre o batente (liftZ + H + 8): 🍽️ COZINHA, 🛏️ QUARTO, 🌳 JARDIM, 🛋️ SALA.

### Living Room Center-TV Layout & Top-Right Square Minimap Button
1. **Botão da Planta Baixa (Top-Right Square Button)**:
   - Posicionado no canto superior direito (`top: 16px; right: 16px; width: 50px; height: 50px;`) em container relativo ao redor do `#viewport`.
   - Estilizado como um quadradinho fofo (`border-radius: 14px`, `border: 2.5px solid #4F46E5`, blur backdrop).
   - Remove a sobrecarga da barra de HUD inferior, melhorando o layout mobile.
2. **Parede das Portas (Norte)**:
   - Mantida livre e desimpedida de móveis volumosos.
   - Centro ocupado pelo **Quadro de Galinhas** (drawLivingRoomArt): moldura rústica, céu azul, sol dourado e a Mama Galinha e o Pintinho no pasto.
3. **Parede da Direita (Leste)**:
   - Sofá Aconchegante encostado sob a janela do jardim (selfAngle = Math.PI / 2).
   - Estante Alta de Livros no canto recuado (x = 118, y = -95, selfAngle = Math.PI / 2).
4. **Centro da Sala**:
   - Tapete Escandinavo em 3D e Mesinha de Centro em carvalho com café e livro na frente do sofá.
   - TV Retrô Vintage posicionada no meio da sala (x = -12, y = 12, selfAngle = -Math.PI / 2), de frente para o tapete e sofá.


---
