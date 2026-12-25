import { describe, expect, it } from 'vitest';
import { evaluateSwipeGesture } from '../../src/ui/gesture.ts';

describe('gesture threshold evaluation', () => {
  it('treats small taps within 9px as normal clicks without swipe', () => {
    expect(evaluateSwipeGesture(0, 0, false)).toEqual({
      suppressClick: false,
      direction: 0,
    });
    expect(evaluateSwipeGesture(6, 5, false)).toEqual({
      suppressClick: false,
      direction: 0,
    });
  });

  it('suppresses clicks on short drags (10-30px) without flipping cards', () => {
    expect(evaluateSwipeGesture(20, 2, true)).toEqual({
      suppressClick: true,
      direction: 0,
    });
    expect(evaluateSwipeGesture(-25, 0, false)).toEqual({
      suppressClick: true,
      direction: 0,
    });
    // Drag moved out and returned near origin still suppresses release click.
    expect(evaluateSwipeGesture(2, 1, true)).toEqual({
      suppressClick: true,
      direction: 0,
    });
  });

  it('ignores diagonal drags that do not exceed the horizontal ratio', () => {
    expect(evaluateSwipeGesture(40, 35, true)).toEqual({
      suppressClick: true,
      direction: 0,
    });
  });

  it('recognizes intentional left and right swipes', () => {
    expect(evaluateSwipeGesture(-50, 10, true)).toEqual({
      suppressClick: true,
      direction: 1,
    });
    expect(evaluateSwipeGesture(45, -8, true)).toEqual({
      suppressClick: true,
      direction: -1,
    });
  });
});
