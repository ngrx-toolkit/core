---
title: withNamedFeature()
---

```typescript
import { withNamedFeature } from '@ngrx-toolkit/core';
```

`withNamedFeature` adds a feature to the store and prefixes all of its members with a name.

## Use Cases

- Use the **same feature multiple times** in one store.
- Avoid **name collisions** between features, especially if they come from a library.

The feature doesn't need to know about its name.

## Usage

```typescript
function withCounter() {
  return signalStoreFeature(
    withState({ count: 0 }),
    withComputed(({ count }) => ({
      double: computed(() => count() * 2),
    })),
    withMethods((store) => ({
      increment() {
        patchState(store, ({ count }) => ({ count: count + 1 }));
      },
    })),
  );
}

const ScoreStore = signalStore(
  { providedIn: 'root' },
  withNamedFeature('home', () => withCounter()),
  withNamedFeature('guest', () => withCounter()),
  withMethods((store) => ({
    reset() {
      patchState(store, { homeCount: 0, guestCount: 0 });
    },
  })),
);

const store = inject(ScoreStore);

store.homeIncrement();
store.homeCount(); // 1
store.homeDouble(); // 2
store.guestCount(); // 0
```

The state can be updated from both sides: inside the feature with its original keys, and in the store with the prefixed ones.

The same applies to state updaters. An updater which returns the original keys, like `setLoaded()` of `withCallState()`, has to be used inside the feature. In the store, it would not find its state.

## Accessing the Store

The feature only sees its own members. If it depends on the store, the factory function gets access to the store and passes on what the feature needs:

```typescript
function withStepCounter(step: Signal<number>) {
  return signalStoreFeature(
    withState({ count: 0 }),
    withMethods((store) => ({
      increment() {
        patchState(store, ({ count }) => ({ count: count + step() }));
      },
    })),
  );
}

signalStore(
  withState({ step: 5 }),
  withNamedFeature('home', ({ step }) => withStepCounter(step)),
);
```

Features with [input constraints](https://ngrx.io/guide/signals/signal-store/custom-store-features#creating-a-custom-feature-with-input) are not supported and cause a type error.

## Naming

| Member in the feature | Member in the store with the name `home` |
| --------------------- | ---------------------------------------- |
| `count`               | `homeCount`                              |
| `_count` (private)    | `_homeCount` (still private)             |
| `[SYMBOL]`            | `[SYMBOL]`                               |

Symbols are not prefixed. A feature that uses them can therefore not be added multiple times.

The names match those of [named entity collections](https://ngrx.io/guide/signals/signal-store/entity-management#named-entity-collections). If the feature uses `withEntities()`, the store can update it by setting `collection` to the name:

```typescript
const TodoStore = signalStore(
  withNamedFeature('todo', () => withEntities<Todo>()),
  withMethods((store) => ({
    add(todo: Todo) {
      patchState(store, addEntity(todo, { collection: 'todo' }));
    },
  })),
);
```
