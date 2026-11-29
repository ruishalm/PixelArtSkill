# Decoration Persistence (3 Slots, LocalStorage & Cloud-Ready)

> Reference for the `pixel-art-3d` skill. Read [`../SKILL.md`](../SKILL.md) first; the mandatory rules there take precedence.

## 9. Arquitetura de Persistência de Decoração (3 Slots, LocalStorage & Cloud-Ready)

Para permitir que o jogador decore sua casa e salve seus layouts personalizados:

### 1. Modelo de Dados Serializável (Deco State JSON)
Apenas as posições e rotações de itens móveis e props são salvas (móveis fixos e paredes mantêm coordenadas estruturais):
```typescript
interface SavedFurnitureItem {
  id: string;
  room: 'living' | 'kitchen' | 'bedroom' | 'garden';
  x: number;
  y: number;
  selfAngle: number;
  surface?: string;
  offX?: number;
  offY?: number;
}

interface RoomDecorSlot {
  version: 1;
  slotIndex: number; // 0, 1 ou 2
  slotName: string;  // Ex: "Meu Cantinho Aconchegante"
  updatedAt: string;
  items: SavedFurnitureItem[];
}
```

### 2. Três Slots de Decoração
- **Slot 1**: "Padrão / Original" (com botão de restaurar layout de fábrica).
- **Slot 2**: "Customizado A".
- **Slot 3**: "Customizado B".

### 3. Camada de Abstração Desacoplada (LocalStorage -> Cloud Auth)
- A interface de persistência utiliza um serviço único `DecorStorageService`:
  ```typescript
  const DecorStorageService = {
    async saveSlot(slotIndex: number, name: string, items: SavedFurnitureItem[]) {
      const payload = { slotIndex, slotName: name, updatedAt: new Date().toISOString(), items };
      localStorage.setItem(`pixel_decor_slot_${slotIndex}`, JSON.stringify(payload));
      // Hook preparado para envio à nuvem quando o jogador efetuar login:
      // if (UserAuth.isLoggedIn()) await api.saveCloudDecor(slotIndex, payload);
    },
    async loadSlot(slotIndex: number): Promise<RoomDecorSlot | null> {
      const data = localStorage.getItem(`pixel_decor_slot_${slotIndex}`);
      return data ? JSON.parse(data) : null;
    }
  };
  ```
- Isso garante que a funcionalidade funcione imediatamente no navegador via `localStorage` e fique 100% pronta para a futura integração de autenticação e contas de usuário.

---
