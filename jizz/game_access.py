"""Who may join, answer and steer a game.

A game token or a question id is not proof of anything: tokens are shared in invite
links and question ids are sequential. These rules go by the player instead.
"""

from jizz.models import Game, PlayerScore


class GameAccessError(ValueError):
    """The player may not do this in this game."""


def is_host(player, game) -> bool:
    return game.host_id is None or game.host_id == player.id


def is_member(player, game) -> bool:
    return game.host_id == player.id or PlayerScore.objects.filter(player=player, game=game).exists()


def check_can_join(player, game) -> None:
    """Members can always (re)connect; others only join a multiplayer game still going."""
    if is_member(player, game):
        return
    if not game.multiplayer or game.ended:
        raise GameAccessError("You can't join this game.")


def check_can_answer(player, question, species_id) -> None:
    """For a new answer by a member. Resending an answer already stored needs no check."""
    game = question.game
    if game.force_ended:
        raise GameAccessError("The game has ended.")

    # The round in play. Others than the host may still answer the last closed one:
    # the host can move on (or time out) while their answer is on its way.
    current = game.question
    if current is None or question.id != current.id:
        closed = game.questions.filter(done=True).order_by('-sequence').first()
        late = closed is not None and question.id == closed.id
        if not late or (is_host(player, game) and not game.multiplayer):
            raise GameAccessError("This question is closed.")

    options = set(question.options.values_list('id', flat=True))
    if options and species_id != question.species_id and species_id not in options:
        raise GameAccessError("That bird is not one of the options.")


def check_can_steer(player, game) -> None:
    """Start the game or move to the next question."""
    if not is_host(player, game):
        raise GameAccessError("Only the host can do that.")


def check_can_end(player, game) -> None:
    """The host at any time; other players once the last round is on the table."""
    if is_host(player, game) or game.ended:
        return
    if game.game_type == Game.GAME_TYPE_SURVIVAL or game.questions.count() < game.length:
        raise GameAccessError("Only the host can end the game now.")
