export interface Poolable {
  reset(): void;
}

/**
 * Generic zero-GC ObjectPool for high-frequency combat entities
 * (projectiles, particles, slash trails, floating damage numbers).
 */
export class ObjectPool<T> {
  private readonly freeList: T[] = [];
  private readonly factory: () => T;
  private readonly resetFn: (item: T) => void;
  private readonly maxSize: number;
  private _created = 0;

  constructor(factory: () => T, resetFn: (item: T) => void, initialCapacity = 0, maxSize = 512) {
    this.factory = factory;
    this.resetFn = resetFn;
    this.maxSize = maxSize;
    for (let i = 0; i < initialCapacity; i++) {
      this.freeList.push(this.factory());
      this._created++;
    }
  }

  public acquire(): T {
    if (this.freeList.length > 0) {
      return this.freeList.pop()!;
    }
    this._created++;
    return this.factory();
  }

  public release(item: T): void {
    this.resetFn(item);
    if (this.freeList.length < this.maxSize) {
      this.freeList.push(item);
    }
  }

  public get availableCount(): number {
    return this.freeList.length;
  }

  public get totalCreated(): number {
    return this._created;
  }

  public clear(): void {
    this.freeList.length = 0;
  }
}
