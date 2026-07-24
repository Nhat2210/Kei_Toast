export const LEITNER_INTERVALS_MS = {
  1: 15 * 60 * 1000,
  2: 1 * 24 * 60 * 60 * 1000,
  3: 3 * 24 * 60 * 60 * 1000,
  4: 7 * 24 * 60 * 60 * 1000,
  5: 14 * 24 * 60 * 60 * 1000
};

export const SpacedRepetition = {
  getNextReviewItem(vocabList, selectedLesson = 'ALL') {
    if (!vocabList || vocabList.length === 0) return null;

    let filteredList = vocabList;
    if (selectedLesson && selectedLesson !== 'ALL') {
      if (Array.isArray(selectedLesson)) {
        if (selectedLesson.length > 0 && !selectedLesson.includes('ALL')) {
          filteredList = vocabList.filter(item => selectedLesson.includes(item.lesson));
        }
      } else {
        filteredList = vocabList.filter(item => item.lesson === selectedLesson);
      }
    }

    if (filteredList.length === 0) return null;

    const now = Date.now();
    const dueItems = filteredList.filter(item => !item.nextReview || item.nextReview <= now);

    if (dueItems.length > 0) {
      dueItems.sort((a, b) => {
        if (a.box !== b.box) return a.box - b.box;
        return (a.nextReview || 0) - (b.nextReview || 0);
      });
      return dueItems[0];
    }

    const sortedFallback = [...filteredList].sort((a, b) => {
      const aTime = a.lastShown || a.nextReview || 0;
      const bTime = b.lastShown || b.nextReview || 0;
      return aTime - bTime;
    });

    return sortedFallback[0];
  },

  processReviewResult(item, result) {
    const now = Date.now();
    let newBox = item.box || 1;
    let nextReviewDelayMs = LEITNER_INTERVALS_MS[1];

    if (result === 'know') {
      newBox = 5;
      nextReviewDelayMs = LEITNER_INTERVALS_MS[5];
    } else if (result === 'forgot') {
      newBox = 1;
      nextReviewDelayMs = LEITNER_INTERVALS_MS[1];
    } else if (result === 'later') {
      nextReviewDelayMs = 30 * 60 * 1000;
    }

    return {
      box: newBox,
      lastShown: now,
      nextReview: now + nextReviewDelayMs
    };
  }
};
