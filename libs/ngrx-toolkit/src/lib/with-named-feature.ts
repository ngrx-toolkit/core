import { WritableSignal } from '@angular/core';
import {
  EmptyFeatureResult,
  patchState,
  signalStoreFeature,
  SignalStoreFeature,
  SignalStoreFeatureResult,
  StateSignals,
  watchState,
  withFeature,
  withHooks,
  withLinkedState,
  withMethods,
  withProps,
  WritableStateSource,
} from '@ngrx/signals';
import { Prettify } from './shared/prettify';
import { capitalize } from './with-data-service';

type InnerStore = Parameters<SignalStoreFeature>[0];

type StoreForFactory<Input extends SignalStoreFeatureResult> = Prettify<
  StateSignals<Input['state']> &
    Input['props'] &
    Input['methods'] &
    WritableStateSource<Input['state']>
>;

type NamedKey<Name extends string, Key> = Key extends `_${infer PrivateKey}`
  ? `_${Name}${Capitalize<PrivateKey>}`
  : Key extends string
    ? `${Name}${Capitalize<Key>}`
    : Key;

type NamedMembers<Name extends string, Members> = {
  [Key in keyof Members as NamedKey<Name, Key>]: Members[Key];
};

export type NamedFeatureResult<
  Name extends string,
  Feature extends SignalStoreFeatureResult,
> = {
  state: NamedMembers<Name, Feature['state']>;
  props: NamedMembers<Name, Feature['props']>;
  methods: NamedMembers<Name, Feature['methods']>;
};

/**
 * Adds a feature to the store and prefixes all of its members with a name.
 *
 * The feature itself doesn't have to know about its name. That makes it
 * possible to use the same feature multiple times in one store, or to avoid
 * name collisions between different features.
 *
 * ```typescript
 * function withCounter() {
 *   return signalStoreFeature(
 *     withState({ count: 0 }),
 *     withMethods((store) => ({
 *       increment() {
 *         patchState(store, ({ count }) => ({ count: count + 1 }));
 *       },
 *     })),
 *   );
 * }
 *
 * const ScoreStore = signalStore(
 *   withNamedFeature('home', () => withCounter()),
 *   withNamedFeature('guest', () => withCounter()),
 * );
 *
 * const store = inject(ScoreStore);
 * store.homeIncrement();
 * store.homeCount(); // 1
 * store.guestCount(); // 0
 * ```
 *
 * The feature only sees its own members. If it depends on the store, the
 * factory can pass on what is needed:
 *
 * ```typescript
 * signalStore(
 *   withState({ step: 5 }),
 *   withNamedFeature('home', ({ step }) => withStepCounter(step)),
 * );
 * ```
 *
 * @param name prefix for the state, properties, and methods of the feature
 * @param featureFactory creates the feature, has access to the store members
 */
export function withNamedFeature<
  Name extends string,
  Input extends SignalStoreFeatureResult,
  Output extends SignalStoreFeatureResult,
>(
  name: Name,
  featureFactory: (
    store: StoreForFactory<Input>,
  ) => SignalStoreFeature<EmptyFeatureResult, Output>,
): SignalStoreFeature<Input, NamedFeatureResult<Name, Output>> {
  return withFeature((storeForFactory) => (store) => {
    const isolatedStore = createEmptyStore(store);
    connectWatchers(store, isolatedStore);

    const feature = featureFactory(storeForFactory)(isolatedStore);

    const namedFeature = signalStoreFeature(
      withLinkedState(() => prefixKeys(name, getStateSlices(feature))),
      withProps(() => prefixKeys(name, feature.props)),
      withMethods(() => prefixKeys(name, feature.methods)),
      withHooks(() => feature.hooks),
    ) as SignalStoreFeature<Input, NamedFeatureResult<Name, Output>>;

    return namedFeature(store);
  });
}

/**
 * Creates a store with the same sections as the given one, but without members.
 */
function createEmptyStore(store: InnerStore): InnerStore {
  return Object.fromEntries(
    Reflect.ownKeys(store).map((section) => [section, {}]),
  ) as InnerStore;
}

/**
 * Returns the writable signals behind the state. `@ngrx/signals` keeps them
 * under `STATE_SOURCE`, which is not exported, but the store's only symbol.
 */
function getStateSlices(
  store: WritableStateSource<object>,
): Record<string | symbol, WritableSignal<unknown>> {
  const [stateSource] = Object.getOwnPropertySymbols(store);
  return Reflect.get(store, stateSource);
}

/**
 * Both stores share the same signals, but `watchState` only gets notified by a
 * `patchState` on the very same store. An empty patch on the other store
 * forwards the notification without touching the state.
 */
function connectWatchers(store: InnerStore, otherStore: InnerStore): void {
  let isForwarded = false;

  const forwardTo = (target: InnerStore) => () => {
    if (isForwarded) {
      isForwarded = false;
      return;
    }

    isForwarded = true;
    try {
      patchState(target, {});
    } finally {
      isForwarded = false;
    }
  };

  onStateChange(store, forwardTo(otherStore));
  onStateChange(otherStore, forwardTo(store));
}

/**
 * Same as `watchState`, but skips the initial call.
 */
function onStateChange(store: InnerStore, callback: () => void): void {
  let isInitialCall = true;

  watchState(store, () => {
    if (isInitialCall) {
      isInitialCall = false;
      return;
    }

    callback();
  });
}

function prefixKeys<Members extends object>(
  name: string,
  members: Members,
): Record<string | symbol, Members[keyof Members]> {
  return Object.fromEntries(
    Reflect.ownKeys(members).map((key) => [
      prefixKey(name, key),
      Reflect.get(members, key),
    ]),
  );
}

/**
 * Members starting with an underscore are private in the SignalStore. The
 * underscore stays in front, so that they are also private with the prefix.
 */
function prefixKey(name: string, key: string | symbol): string | symbol {
  if (typeof key === 'symbol') {
    return key;
  }

  return key.startsWith('_')
    ? `_${name}${capitalize(key.slice(1))}`
    : `${name}${capitalize(key)}`;
}
