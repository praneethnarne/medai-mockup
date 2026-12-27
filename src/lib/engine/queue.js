/** Returns a function that runs the jobs given to it one after another. A failed job doesn't stop the next. */
export function oneAtATime() {
  let last = Promise.resolve();
  return (job) => {
    const mine = last.then(job);
    last = mine.catch(() => {});
    return mine;
  };
}
