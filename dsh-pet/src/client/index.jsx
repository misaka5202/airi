import { PetOverlay } from './pet-overlay.jsx'

/**
 * Client half entry. The Harness browser loader calls `factory(require)` and
 * mounts every slot registration this module returns.
 */
export default {
  inject: ['slots'],
  apply(ctx) {
    ctx.slots.inject('shell.overlay', () => ctx.slots.register({
      name: 'shell.overlay',
      id: 'airi-pet.overlay',
      order: 60,
    }, PetOverlay))
  },
}
