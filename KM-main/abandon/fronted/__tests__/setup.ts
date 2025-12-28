class ROClass {
  constructor(callback?: (entries: any[], observer: ResizeObserver) => void) {}
  observe(target?: Element) {}
  unobserve(target?: Element) {}
  disconnect() {}
}
(globalThis as any).ResizeObserver = (globalThis as any).ResizeObserver || (ROClass as any);
