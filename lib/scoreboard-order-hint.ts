export const DRAG_HINT_SEEN_4V4_KEY = "dbd-drag-hint-seen-4v4"

export type PlayableItem = {
  id?: string
  played: boolean
}

/**
 * Checks if a player at a given index in a team's roster was entered out of order
 * (i.e. this player has played: true, but at least one player before them has played: false).
 */
export function isPlayerEnteredOutOfOrder<T extends PlayableItem>(
  roster: readonly T[],
  index: number
): boolean {
  if (index <= 0 || index >= roster.length) return false
  const current = roster[index]
  if (!current || !current.played) return false
  return roster.slice(0, index).some((prev) => !prev.played)
}

/**
 * Finds the ID of the first player entered out of order in a roster.
 */
export function getFirstOutOfOrderPlayerId<T extends PlayableItem & { id: string }>(
  roster: readonly T[]
): string | null {
  for (let i = 1; i < roster.length; i++) {
    if (isPlayerEnteredOutOfOrder(roster, i)) {
      return roster[i].id
    }
  }
  return null
}

/**
 * Automatically repositions a player to the top of the unplayed queue when their score is entered.
 * If the player was not yet played (played === false) and there are unplayed players before them,
 * swaps the player with the first unplayed slot in the roster.
 * If the player is already marked as played, updates their properties in place without reordering.
 */
export function autoLineupRosterOnScore<T extends { id: string; played: boolean }>(
  roster: readonly T[],
  scoredPlayerId: string,
  updatedProperties: Partial<T>,
): T[] {
  const currentIndex = roster.findIndex((p) => p.id === scoredPlayerId)
  if (currentIndex === -1) return [...roster]

  const currentPlayer = roster[currentIndex]

  // If the player was already marked as played, do not reorder. Just update their properties in place.
  if (currentPlayer.played) {
    return roster.map((p, idx) =>
      idx === currentIndex ? { ...p, ...updatedProperties } : p,
    )
  }

  // Find the first unplayed slot in the roster.
  const firstUnplayedIndex = roster.findIndex((p) => !p.played)

  // If there are no unplayed slots or the player is already at the first unplayed slot, update without swap.
  if (firstUnplayedIndex === -1 || firstUnplayedIndex === currentIndex) {
    return roster.map((p, idx) =>
      idx === currentIndex ? { ...p, ...updatedProperties } : p,
    )
  }

  // Swap currentIndex with firstUnplayedIndex.
  const next = [...roster]
  const targetSlotPlayer = next[firstUnplayedIndex]
  const updatedScoredPlayer = { ...currentPlayer, ...updatedProperties }

  next[firstUnplayedIndex] = updatedScoredPlayer
  next[currentIndex] = targetSlotPlayer

  return next
}

/**
 * Automatically packs played players continuously at the top when a score is cancelled.
 * Sets the cancelled player's kills to 0 and played to false.
 * If there are remaining played players, they are pulled to the top preserving relative order,
 * followed by unplayed players preserving their relative order.
 */
export function autoLineupRosterOnCancel<T extends { id: string; played: boolean; kills?: number }>(
  roster: readonly T[],
  cancelledPlayerId: string,
): T[] {
  const currentIndex = roster.findIndex((p) => p.id === cancelledPlayerId)
  if (currentIndex === -1) return [...roster]

  const updated = roster.map((p, idx) =>
    idx === currentIndex ? { ...p, kills: 0, played: false } : p,
  )

  const playedPlayers = updated.filter((p) => p.played)
  const unplayedPlayers = updated.filter((p) => !p.played)

  return [...playedPlayers, ...unplayedPlayers]
}

export type OrderableTeam = "thomas" | "ada"

export type OrderablePlayer = {
  id: string
  played: boolean
}

/**
 * Normalizes a team's roster for play-order calculation by placing played players
 * before unplayed players while preserving each group's relative visual order.
 */
export function partitionRosterByPlayed<T extends OrderablePlayer>(
  roster: readonly T[],
): T[] {
  const played = roster.filter((player) => player.played)
  const unplayed = roster.filter((player) => !player.played)
  return [...played, ...unplayed]
}

/**
 * Builds the alternating expected play order (A1 -> B1 -> A2 -> B2 ...).
 * Played players are paired ahead of unplayed players so dragging a scored
 * player down does not scramble the remaining unplayed queue.
 */
export function buildIdealPlayOrder<T extends OrderablePlayer>(
  thomas: readonly T[],
  ada: readonly T[],
  firstAttackTeam: OrderableTeam | null,
): Array<{ playerId: string; team: OrderableTeam }> {
  const firstTeam: OrderableTeam = firstAttackTeam ?? "thomas"
  const secondTeam: OrderableTeam = firstTeam === "thomas" ? "ada" : "thomas"
  const firstRoster = partitionRosterByPlayed(
    firstTeam === "thomas" ? thomas : ada,
  )
  const secondRoster = partitionRosterByPlayed(
    secondTeam === "thomas" ? thomas : ada,
  )

  const maxLen = Math.max(firstRoster.length, secondRoster.length)
  const sequence: Array<{ playerId: string; team: OrderableTeam }> = []
  for (let index = 0; index < maxLen; index += 1) {
    if (index < firstRoster.length) {
      sequence.push({ playerId: firstRoster[index].id, team: firstTeam })
    }
    if (index < secondRoster.length) {
      sequence.push({ playerId: secondRoster[index].id, team: secondTeam })
    }
  }
  return sequence
}

/**
 * Returns the next expected player in alternating team order.
 */
export function getNextExpectedPlayer<T extends OrderablePlayer>(
  thomas: readonly T[],
  ada: readonly T[],
  firstAttackTeam: OrderableTeam | null,
): { playerId: string; team: OrderableTeam } | null {
  const hasAnyPlayed =
    thomas.some((player) => player.played) ||
    ada.some((player) => player.played)
  if (!firstAttackTeam && !hasAnyPlayed) return null

  const playedById = new Map(
    [...thomas, ...ada].map((player) => [player.id, player.played]),
  )
  for (const slot of buildIdealPlayOrder(thomas, ada, firstAttackTeam)) {
    if (!playedById.get(slot.playerId)) return slot
  }
  return null
}

/**
 * Resolves who holds first-attacker (선공) when a 4v4 score is recorded.
 * - If no one has played yet or no first attacker is set, locks onto the scored player.
 * - If the current first attacker has not played yet (e.g., pending after cancelling
 *   their score) and their team scores, locks onto that newly scored player.
 * - If the pending team still has 0 played while the opposing team reaches 2+ played,
 *   transfers first-attacker to the opposing team's first played player.
 */
export function resolveFirstAttackerOnScore<T extends OrderablePlayer>(
  thomas: readonly T[],
  ada: readonly T[],
  team: OrderableTeam,
  playerId: string,
  currentFirstAttackerId: string | null,
): string {
  const allPlayers = [...thomas, ...ada]
  const hasAnyScore = allPlayers.some((player) => player.played)
  if (!hasAnyScore || !currentFirstAttackerId) {
    return playerId
  }

  const currentFirstAttacker = allPlayers.find(
    (player) => player.id === currentFirstAttackerId,
  )
  if (!currentFirstAttacker) {
    return playerId
  }

  if (currentFirstAttacker.played) {
    return currentFirstAttackerId
  }

  const firstAttackTeam: OrderableTeam = thomas.some(
    (player) => player.id === currentFirstAttackerId,
  )
    ? "thomas"
    : "ada"

  if (firstAttackTeam === team) {
    return playerId
  }

  const scoringTeamRoster = team === "thomas" ? thomas : ada
  const otherTeamRoster = team === "thomas" ? ada : thomas
  const isNewScoreInScoringTeam = !scoringTeamRoster.find(
    (player) => player.id === playerId,
  )?.played
  const scoringTeamHasPlayedBefore = scoringTeamRoster.some(
    (player) => player.played,
  )
  const otherTeamHasPlayed = otherTeamRoster.some((player) => player.played)

  if (
    isNewScoreInScoringTeam &&
    !otherTeamHasPlayed &&
    scoringTeamHasPlayedBefore
  ) {
    const firstPlayedInScoringTeam = scoringTeamRoster.find(
      (player) => player.played,
    )
    return firstPlayedInScoringTeam?.id ?? playerId
  }

  return currentFirstAttackerId
}

/**
 * Resolves who holds first-attacker (선공) after a 4v4 score is cancelled.
 * Keeps the first-attack right pending on the cancelled team's top slot when
 * their played count drops to 0 while the opposing team already has a score,
 * preventing an accidental misclick correction from flipping first-attack teams.
 */
export function resolveFirstAttackerOnCancel<T extends OrderablePlayer>(
  nextThomas: readonly T[],
  nextAda: readonly T[],
  cancelledTeam: OrderableTeam,
  cancelledPlayerId: string,
  currentFirstAttackerId: string | null,
): string | null {
  const thomasPlayed = nextThomas.filter((player) => player.played)
  const adaPlayed = nextAda.filter((player) => player.played)

  if (thomasPlayed.length === 0 && adaPlayed.length === 0) {
    return null
  }

  if (currentFirstAttackerId !== cancelledPlayerId) {
    return currentFirstAttackerId
  }

  const cancelledTeamRoster =
    cancelledTeam === "thomas" ? nextThomas : nextAda
  const cancelledTeamPlayed =
    cancelledTeam === "thomas" ? thomasPlayed : adaPlayed
  const otherTeamPlayed =
    cancelledTeam === "thomas" ? adaPlayed : thomasPlayed

  if (cancelledTeamPlayed.length > 0) {
    return cancelledTeamPlayed[0].id
  }

  if (cancelledTeamRoster.length > 0) {
    return cancelledTeamRoster[0].id
  }

  return otherTeamPlayed[0]?.id ?? null
}


