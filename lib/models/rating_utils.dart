/// Calcula el rating efectivo a partir de las 4 sub-notas (si existen) o del
/// rating global proporcionado como respaldo.
double? computeEffectiveRating({
  double? rating,
  double? ratingGameplay,
  double? ratingNarrative,
  double? ratingSoundtrack,
  double? ratingVisuals,
}) {
  var sum = 0.0;
  var count = 0;
  if (ratingGameplay != null) {
    sum += ratingGameplay;
    count++;
  }
  if (ratingNarrative != null) {
    sum += ratingNarrative;
    count++;
  }
  if (ratingSoundtrack != null) {
    sum += ratingSoundtrack;
    count++;
  }
  if (ratingVisuals != null) {
    sum += ratingVisuals;
    count++;
  }
  if (count > 0) return sum / count;
  return rating;
}
