import { computed, effect, Injector, signal, Signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  EmptyFeatureResult,
  getState,
  patchState,
  signalStore,
  signalStoreFeature,
  SignalStoreFeature,
  type,
  watchState,
  withComputed,
  withHooks,
  withLinkedState,
  withMethods,
  withState,
} from '@ngrx/signals';
import { addEntity, withEntities } from '@ngrx/signals/entities';
import { withUndoRedo } from './undo-redo/with-undo-redo';
import { withNamedFeature } from './with-named-feature';

function withCounter(initialCount = 0) {
  return signalStoreFeature(
    withState({ count: initialCount }),
    withComputed(({ count }) => ({ double: computed(() => count() * 2) })),
    withMethods((store) => ({
      setCount(count: number) {
        patchState(store, { count });
      },
    })),
  );
}

describe('withNamedFeature', () => {
  const setup = () => {
    const ScoreStore = signalStore(
      { providedIn: 'root', protectedState: false },
      withNamedFeature('home', () => withCounter(1)),
      withNamedFeature('guest', () => withCounter(2)),
    );

    return TestBed.inject(ScoreStore);
  };

  describe('members', () => {
    it('should prefix state, properties, and methods', () => {
      const store = setup();

      expect(Object.keys(store)).toEqual([
        'homeCount',
        'guestCount',
        'homeDouble',
        'guestDouble',
        'homeSetCount',
        'guestSetCount',
      ]);
    });

    it('should keep features with different names independent', () => {
      const store = setup();

      store.homeSetCount(10);

      expect(getState(store)).toEqual({ homeCount: 10, guestCount: 2 });
      expect(store.homeDouble()).toBe(20);
      expect(store.guestDouble()).toBe(4);
    });

    it('should support the same feature with and without a name', () => {
      const Store = signalStore(
        { providedIn: 'root' },
        withCounter(1),
        withNamedFeature('other', () => withCounter(2)),
      );
      const store = TestBed.inject(Store);

      store.setCount(5);

      expect(store.count()).toBe(5);
      expect(store.otherCount()).toBe(2);
    });

    it('should support nesting', () => {
      const Store = signalStore(
        { providedIn: 'root' },
        withNamedFeature('outer', () =>
          signalStoreFeature(withNamedFeature('inner', () => withCounter())),
        ),
      );
      const store = TestBed.inject(Store);

      store.outerInnerSetCount(3);

      expect(store.outerInnerCount()).toBe(3);
      expect(store.outerInnerDouble()).toBe(6);
    });

    it('should provide deep signals', () => {
      const Store = signalStore(
        { providedIn: 'root', protectedState: false },
        withNamedFeature('current', () =>
          withState({ user: { address: { city: 'Vienna' } } }),
        ),
      );
      const store = TestBed.inject(Store);

      patchState(store, { currentUser: { address: { city: 'Graz' } } });

      expect(store.currentUser.address.city()).toBe('Graz');
    });

    it('should support state with keys of a writable signal', () => {
      const Store = signalStore(
        { providedIn: 'root', protectedState: false },
        withNamedFeature('chess', () =>
          withState({ board: { set: 'wood', update: 1, asReadonly: true } }),
        ),
      );
      const store = TestBed.inject(Store);

      patchState(store, {
        chessBoard: { set: 'marble', update: 2, asReadonly: false },
      });

      expect(store.chessBoard.set()).toBe('marble');
    });

    it('should keep private members private', () => {
      const Store = signalStore(
        { providedIn: 'root' },
        withNamedFeature('home', () =>
          signalStoreFeature(
            withState({ _secret: 1 }),
            withMethods((store) => ({ reveal: () => store._secret() })),
          ),
        ),
        withMethods((store) => ({ revealHome: () => store._homeSecret() })),
      );
      const store = TestBed.inject(Store);

      expect(store.homeReveal()).toBe(1);
      expect(store.revealHome()).toBe(1);
      // @ts-expect-error private members are not part of the public API
      expect(store._homeSecret).toBeDefined();
    });

    it('should warn if a prefixed member already exists', () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation();
      const Store = signalStore(
        { providedIn: 'root' },
        withState({ homeCount: 0 }),
        withNamedFeature('home', () => withCounter()),
      );

      TestBed.inject(Store);

      expect(warn).toHaveBeenCalledWith(
        '@ngrx/signals: SignalStore members cannot be overridden.',
        'Trying to override:',
        'homeCount',
      );
      warn.mockRestore();
    });
  });

  describe('state', () => {
    it('should update the feature from the store', () => {
      const store = setup();

      patchState(store, { homeCount: 7 });

      expect(store.homeCount()).toBe(7);
      expect(store.homeDouble()).toBe(14);
    });

    it('should stay in sync with linked state', () => {
      const page = signal(1);
      const Store = signalStore(
        { providedIn: 'root', protectedState: false },
        withNamedFeature('users', () =>
          signalStoreFeature(
            withState({ ids: [1, 2] }),
            withLinkedState(({ ids }) => ({
              page: () => page(),
              selectedId: () => ids()[0],
            })),
            withMethods((store) => ({
              getSelection: () => [store.page(), store.selectedId()],
            })),
          ),
        ),
      );
      const store = TestBed.inject(Store);

      page.set(2);
      patchState(store, { usersIds: [3, 4] });

      expect(store.usersPage()).toBe(2);
      expect(store.usersSelectedId()).toBe(3);
      expect(store.usersGetSelection()).toEqual([2, 3]);
    });

    it('should find the state if the store has further symbols', () => {
      const withFurtherSymbol: SignalStoreFeature<
        EmptyFeatureResult,
        EmptyFeatureResult
      > = (store) => ({ [Symbol('further')]: {}, ...store });
      const Store = signalStore(
        { providedIn: 'root', protectedState: false },
        withFurtherSymbol,
        withNamedFeature('home', () => withCounter()),
      );
      const store = TestBed.inject(Store);

      patchState(store, { homeCount: 3 });

      expect(store.homeDouble()).toBe(6);
    });

    it('should be compatible with named entities', () => {
      type Todo = { id: number; title: string };
      const Store = signalStore(
        { providedIn: 'root', protectedState: false },
        withNamedFeature('todo', () =>
          signalStoreFeature(
            withEntities<Todo>(),
            withMethods((store) => ({
              add(todo: Todo) {
                patchState(store, addEntity(todo));
              },
            })),
          ),
        ),
      );
      const store = TestBed.inject(Store);

      store.todoAdd({ id: 1, title: 'inside' });
      patchState(
        store,
        addEntity({ id: 2, title: 'outside' }, { collection: 'todo' }),
      );

      expect(store.todoEntities()).toEqual([
        { id: 1, title: 'inside' },
        { id: 2, title: 'outside' },
      ]);
    });
  });

  describe('store access', () => {
    function withSum(a: Signal<number>, b: Signal<number>) {
      return withComputed(() => ({ sum: computed(() => a() + b()) }));
    }

    it('should pass the store members to the factory', () => {
      const Store = signalStore(
        { providedIn: 'root', protectedState: false },
        withState({ a: 1, b: 2 }),
        withNamedFeature('total', ({ a, b }) => withSum(a, b)),
      );
      const store = TestBed.inject(Store);

      patchState(store, { a: 5 });

      expect(store.totalSum()).toBe(7);
    });

    it('should not accept a feature with input constraints', () => {
      function withDouble() {
        return signalStoreFeature(
          { state: type<{ a: number }>() },
          withComputed(({ a }) => ({ double: computed(() => a() * 2) })),
        );
      }

      signalStore(
        withState({ a: 1 }),
        // @ts-expect-error the feature doesn't have access to `a`
        withNamedFeature('total', () => withDouble()),
      );
    });
  });

  describe('hooks', () => {
    it('should run the hooks of the store and of all features', () => {
      const calls: string[] = [];
      const withLogger = (name: string) =>
        withHooks({
          onInit: () => void calls.push(`${name} init`),
          onDestroy: () => void calls.push(`${name} destroy`),
        });
      const Store = signalStore(
        withLogger('store'),
        withNamedFeature('a', () => withLogger('a')),
        withNamedFeature('b', () => withLogger('b')),
      );

      TestBed.configureTestingModule({ providers: [Store] });
      TestBed.inject(Store);
      TestBed.resetTestingModule();

      expect(calls).toEqual([
        'store init',
        'a init',
        'b init',
        'store destroy',
        'a destroy',
        'b destroy',
      ]);
    });
  });

  describe('watchState', () => {
    function withHistory() {
      const history: number[] = [];

      return signalStoreFeature(
        withCounter(),
        withMethods(() => ({ getHistory: () => history })),
        withHooks((store) => ({
          onInit() {
            watchState(store, ({ count }) => history.push(count));
          },
        })),
      );
    }

    const setupWatchers = () => {
      const Store = signalStore(
        { providedIn: 'root', protectedState: false },
        withNamedFeature('home', () => withHistory()),
      );
      const store = TestBed.inject(Store);
      const history: number[] = [];
      watchState(store, ({ homeCount }) => history.push(homeCount), {
        injector: TestBed.inject(Injector),
      });

      return { store, history };
    };

    it('should notify the store once about a change in the feature', () => {
      const { store, history } = setupWatchers();

      store.homeSetCount(1);
      store.homeSetCount(2);

      expect(history).toEqual([0, 1, 2]);
    });

    it('should notify the feature once about a change in the store', () => {
      const { store, history } = setupWatchers();

      patchState(store, { homeCount: 1 });
      patchState(store, { homeCount: 2 });

      expect(store.homeGetHistory()).toEqual([0, 1, 2]);
      expect(history).toEqual([0, 1, 2]);
    });

    it('should notify about a change made by a watcher', () => {
      const Store = signalStore(
        { providedIn: 'root', protectedState: false },
        withNamedFeature('home', () =>
          signalStoreFeature(
            withCounter(),
            withHooks((store) => ({
              onInit() {
                watchState(store, ({ count }) => {
                  if (count > 10) {
                    patchState(store, { count: 10 });
                  }
                });
              },
            })),
          ),
        ),
      );
      const store = TestBed.inject(Store);
      let lastCount = 0;
      watchState(store, ({ homeCount }) => (lastCount = homeCount), {
        injector: TestBed.inject(Injector),
      });

      patchState(store, { homeCount: 50 });

      expect(getState(store)).toEqual({ homeCount: 10 });
      expect(lastCount).toBe(10);
    });

    describe('with a watcher registered before the feature', () => {
      const setupEarlyWatcher = (watcher: (count: number) => void) => {
        const Store = signalStore(
          { providedIn: 'root', protectedState: false },
          withMethods((store) => {
            watchState(store, () => {
              const { homeCount } = getState(store) as { homeCount?: number };
              watcher(homeCount ?? 0);
            });
            return {};
          }),
          withNamedFeature('home', () =>
            signalStoreFeature(
              withHistory(),
              withHooks((store) => ({
                onInit() {
                  watchState(store, ({ count }) => {
                    if (count > 10) {
                      patchState(store, { count: 10 });
                    }
                  });
                },
              })),
            ),
          ),
        );

        return TestBed.inject(Store);
      };

      it('should notify it about a change made by a watcher of the feature', () => {
        const history: number[] = [];
        const store = setupEarlyWatcher((count) => history.push(count));

        patchState(store, { homeCount: 50 });

        expect(history).toEqual([0, 50, 10]);
      });

      it('should keep notifying the feature after it has thrown', () => {
        const store = setupEarlyWatcher((count) => {
          if (count === 1) {
            throw new Error('watcher failed');
          }
        });

        expect(() => store.homeSetCount(1)).toThrow('watcher failed');
        patchState(store, { homeCount: 2 });

        expect(store.homeGetHistory()).toEqual([0, 2]);
      });
    });

    it('should run effects once per change', () => {
      const store = setup();
      const states: object[] = [];
      TestBed.runInInjectionContext(() =>
        effect(() => void states.push(getState(store))),
      );
      TestBed.tick();

      store.homeSetCount(3);
      TestBed.tick();

      expect(states).toEqual([
        { homeCount: 1, guestCount: 2 },
        { homeCount: 3, guestCount: 2 },
      ]);
    });

    it('should allow undoing a change of the feature', () => {
      const Store = signalStore(
        { providedIn: 'root' },
        withNamedFeature('home', () => withCounter()),
        withUndoRedo({ keys: ['homeCount'] }),
      );
      const store = TestBed.inject(Store);

      store.homeSetCount(1);
      store.homeSetCount(2);
      store.undo();

      expect(store.homeCount()).toBe(1);
    });
  });
});
