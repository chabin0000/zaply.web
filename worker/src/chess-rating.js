const RATING_FLOOR = 100;

export function expectedScore(rating, opponentRating) {
  return 1 / (1 + 10 ** ((opponentRating - rating) / 400));
}

export function kFactor(gamesPlayed) {
  return gamesPlayed < 5 ? 96 : 64;
}

export function calculateRatedResult(white, black, result) {
  const scores = result === "white" ? [1, 0] : result === "black" ? [0, 1] : [0.5, 0.5];
  const whiteChange = Math.round(kFactor(white.gamesPlayed) * (scores[0] - expectedScore(white.rating, black.rating)));
  const blackChange = Math.round(kFactor(black.gamesPlayed) * (scores[1] - expectedScore(black.rating, white.rating)));
  const whiteRating = Math.max(RATING_FLOOR, white.rating + whiteChange);
  const blackRating = Math.max(RATING_FLOOR, black.rating + blackChange);
  return {
    whiteRating,
    blackRating,
    whiteDelta: whiteRating - white.rating,
    blackDelta: blackRating - black.rating,
  };
}
