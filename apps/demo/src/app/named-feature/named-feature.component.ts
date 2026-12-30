import { Component, computed, inject, Signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { withNamedFeature } from '@ngrx-toolkit/core';
import {
  patchState,
  signalStore,
  signalStoreFeature,
  withComputed,
  withMethods,
  withState,
} from '@ngrx/signals';

function withScore(target: Signal<number>) {
  return signalStoreFeature(
    withState({ points: 0 }),
    withComputed(({ points }) => ({
      hasWon: computed(() => points() >= target()),
    })),
    withMethods((store) => ({
      score() {
        patchState(store, ({ points }) => ({ points: points + 1 }));
      },
    })),
  );
}

const MatchStore = signalStore(
  { providedIn: 'root' },
  withState({ target: 3 }),
  withNamedFeature('home', ({ target }) => withScore(target)),
  withNamedFeature('guest', ({ target }) => withScore(target)),
  withMethods((store) => ({
    restart() {
      patchState(store, { homePoints: 0, guestPoints: 0 });
    },
  })),
);

@Component({
  template: `
    <h2>
      <pre>withNamedFeature</pre>
    </h2>

    <p>The first team with {{ matchStore.target() }} points wins.</p>

    <button mat-raised-button (click)="matchStore.homeScore()">
      Home scores
    </button>
    <button mat-raised-button (click)="matchStore.guestScore()">
      Guest scores
    </button>
    <button mat-raised-button (click)="matchStore.restart()">Restart</button>

    <p>
      Result: {{ matchStore.homePoints() }} : {{ matchStore.guestPoints() }}
    </p>

    @if (matchStore.homeHasWon()) {
      <p>Home wins</p>
    } @else if (matchStore.guestHasWon()) {
      <p>Guest wins</p>
    }
  `,
  imports: [MatButton],
})
export class NamedFeatureComponent {
  protected readonly matchStore = inject(MatchStore);
}
