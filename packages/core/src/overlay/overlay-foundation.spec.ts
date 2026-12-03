import { TestBed } from '@angular/core/testing';
import { DOCUMENT } from '@angular/common';
import { TemplateRef, ViewContainerRef } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OverlayService } from './overlay.service';

function fakeViewContainer(content: HTMLElement): ViewContainerRef {
  return {
    createEmbeddedView: () => ({
      rootNodes: [content],
      detectChanges: () => {},
      onDestroy: () => {},
      destroy: () => content.remove(),
    }),
  } as unknown as ViewContainerRef;
}

describe('overlay foundation contracts', () => {
  let doc: Document;
  let frames: Map<number, FrameRequestCallback>;
  let frameId: number;
  let observed: Set<Element>;
  let boxes: Array<ResizeObserverBoxOptions | undefined>;
  const originalResizeObserver = window.ResizeObserver;

  const flushFrames = () => {
    const pending = [...frames.values()];
    frames.clear();
    pending.forEach((callback) => callback(0));
  };

  beforeEach(() => {
    TestBed.resetTestingModule();
    doc = TestBed.inject(DOCUMENT);
    frames = new Map();
    frameId = 0;
    observed = new Set();
    boxes = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.set(++frameId, callback);
      return frameId;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => void frames.delete(id));
    window.ResizeObserver = class {
      observe(el: Element, options?: ResizeObserverOptions) {
        boxes.push(options?.box);
        observed.add(el);
      }
      unobserve(el: Element) {
        observed.delete(el);
      }
      disconnect() {
        observed.clear();
      }
    } as unknown as typeof ResizeObserver;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.ResizeObserver = originalResizeObserver;
    doc.body.innerHTML = '';
  });

  const create = (anchor = doc.body.appendChild(doc.createElement('button'))) => {
    const content = doc.createElement('div');
    const ref = TestBed.inject(OverlayService).create(
      {} as TemplateRef<unknown>,
      fakeViewContainer(content),
      anchor,
    );
    return { ref, anchor, content };
  };

  it('observes the border box, so padding and border changes re-position', () => {
    const { ref } = create();
    ref.open();
    flushFrames();
    expect(boxes).toEqual(['border-box', 'border-box']);
    ref.destroy();
  });

  it('tracks the new anchor after setAnchor while open', () => {
    const { ref, anchor, content } = create();
    ref.open();
    flushFrames();
    expect(observed).toEqual(new Set([content, anchor]));

    const next = doc.body.appendChild(doc.createElement('button'));
    next.id = 'next';
    ref.setAnchor(next);

    expect(observed).toEqual(new Set([content, next]));
    ref.destroy();
    expect(observed.size).toBe(0);
  });

  it('stops observing an element anchor after switching to a virtual anchor', () => {
    const { ref, content } = create();
    ref.open();
    flushFrames();
    ref.setVirtualAnchor({ x: 10, y: 10 });
    expect(observed).toEqual(new Set([content]));
    ref.destroy();
  });

  it('schedules no frame when a mounted$ subscriber closes the overlay', () => {
    const { ref } = create();
    ref.mounted$.subscribe(() => ref.close());
    ref.open();
    expect(ref.isOpen).toBe(false);
    expect(frames.size).toBe(0);
  });

  it('removes its body container when the application is destroyed', () => {
    const { ref } = create();
    ref.open();
    expect(doc.querySelectorAll('[data-qz-overlay-container]').length).toBe(1);

    TestBed.resetTestingModule();

    expect(doc.querySelectorAll('[data-qz-overlay-container]').length).toBe(0);
  });

  it('keeps a hidden (zero-size) anchor open: closing it is the consumer’s decision', () => {
    const { ref, anchor } = create();
    ref.open();
    flushFrames();
    anchor.style.display = 'none';
    ref.updatePosition();
    expect(ref.isOpen).toBe(true);
    ref.destroy();
  });
});
