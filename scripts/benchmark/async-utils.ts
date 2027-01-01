export async function mapSequential<TItem, TResult>(
  items: readonly TItem[],
  mapper: (item: TItem, index: number) => Promise<TResult>,
): Promise<TResult[]> {
  const results: TResult[] = [];
  const visit = async (index: number): Promise<void> => {
    if (index >= items.length) {
      return;
    }
    const item = items[index];
    if (item === undefined) {
      return;
    }
    results.push(await mapper(item, index));
    await visit(index + 1);
  };
  await visit(0);
  return results;
}

export async function forEachSequential<TItem>(
  items: readonly TItem[],
  visitor: (item: TItem, index: number) => Promise<void>,
): Promise<void> {
  const visit = async (index: number): Promise<void> => {
    if (index >= items.length) {
      return;
    }
    const item = items[index];
    if (item === undefined) {
      return;
    }
    await visitor(item, index);
    await visit(index + 1);
  };
  await visit(0);
}

export async function repeatSequential(count: number, visitor: (index: number) => Promise<void>): Promise<void> {
  const visit = async (index: number): Promise<void> => {
    if (index >= count) {
      return;
    }
    await visitor(index);
    await visit(index + 1);
  };
  await visit(0);
}
