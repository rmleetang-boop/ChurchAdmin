type Worker = { name: string; email: string };

const normalize = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function matchingWorkers<T extends Worker>(workers: T[], query: string): T[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return workers;
  return workers.filter(worker => {
    const index = normalize(worker.name + " " + worker.email);
    return words.every(word => index.includes(word));
  });
}
