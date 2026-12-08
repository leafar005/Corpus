import 'package:flutter/material.dart';
import 'corpus_icon_kind.dart';
import 'corpus_tabler_icon_builders.dart';

/// Shared Tabler SVG icon widget with reliable tinting on web/dark mode.
class CorpusTablerIcon extends StatelessWidget {
  const CorpusTablerIcon(
    this.kind, {
    super.key,
    this.size,
    this.color,
  });

  final CorpusIconKind kind;
  final double? size;
  final Color? color;

  // ── Nav / settings shortcuts ──────────────────────────────────────────
  const CorpusTablerIcon.home({super.key, this.size, this.color})
      : kind = CorpusIconKind.home;

  const CorpusTablerIcon.compass({super.key, this.size, this.color})
      : kind = CorpusIconKind.compass;

  const CorpusTablerIcon.search({super.key, this.size, this.color})
      : kind = CorpusIconKind.search;

  const CorpusTablerIcon.users({super.key, this.size, this.color})
      : kind = CorpusIconKind.users;

  const CorpusTablerIcon.tag({super.key, this.size, this.color})
      : kind = CorpusIconKind.tag;

  const CorpusTablerIcon.gamepad({super.key, this.size, this.color})
      : kind = CorpusIconKind.gamepad;

  const CorpusTablerIcon.user({super.key, this.size, this.color})
      : kind = CorpusIconKind.person;

  const CorpusTablerIcon.userFilled({super.key, this.size, this.color})
      : kind = CorpusIconKind.userFilled;

  const CorpusTablerIcon.userPlus({super.key, this.size, this.color})
      : kind = CorpusIconKind.personAdd;

  const CorpusTablerIcon.palette({super.key, this.size, this.color})
      : kind = CorpusIconKind.palette;

  const CorpusTablerIcon.bell({super.key, this.size, this.color})
      : kind = CorpusIconKind.bell;

  const CorpusTablerIcon.plug({super.key, this.size, this.color})
      : kind = CorpusIconKind.plug;

  const CorpusTablerIcon.info({super.key, this.size, this.color})
      : kind = CorpusIconKind.info;

  const CorpusTablerIcon.chevronRight({super.key, this.size, this.color})
      : kind = CorpusIconKind.chevronRight;

  const CorpusTablerIcon.language({super.key, this.size, this.color})
      : kind = CorpusIconKind.language;

  const CorpusTablerIcon.timer({super.key, this.size, this.color})
      : kind = CorpusIconKind.accessTime;

  const CorpusTablerIcon.trashX({super.key, this.size, this.color})
      : kind = CorpusIconKind.trashX;

  const CorpusTablerIcon.logout({super.key, this.size, this.color})
      : kind = CorpusIconKind.logout;

  const CorpusTablerIcon.broom({super.key, this.size, this.color})
      : kind = CorpusIconKind.broom;

  const CorpusTablerIcon.clear({super.key, this.size, this.color})
      : kind = CorpusIconKind.clear;

  const CorpusTablerIcon.tune({super.key, this.size, this.color})
      : kind = CorpusIconKind.tune;

  const CorpusTablerIcon.star({super.key, this.size, this.color})
      : kind = CorpusIconKind.star;

  const CorpusTablerIcon.thumbUp({super.key, this.size, this.color})
      : kind = CorpusIconKind.thumbUp;

  const CorpusTablerIcon.thumbUpOff({super.key, this.size, this.color})
      : kind = CorpusIconKind.thumbUpAltOutlined;

  const CorpusTablerIcon.message({super.key, this.size, this.color})
      : kind = CorpusIconKind.chatBubbleOutline;

  const CorpusTablerIcon.repeat({super.key, this.size, this.color})
      : kind = CorpusIconKind.replay;

  const CorpusTablerIcon.lock({super.key, this.size, this.color})
      : kind = CorpusIconKind.lock;

  const CorpusTablerIcon.login({super.key, this.size, this.color})
      : kind = CorpusIconKind.login;

  @override
  Widget build(BuildContext context) {
    final theme = IconTheme.of(context);
    final resolvedSize = size ?? theme.size ?? 24;
    final resolvedColor =
        color ?? theme.color ?? Theme.of(context).colorScheme.onSurfaceVariant;

    return SizedBox(
      width: resolvedSize,
      height: resolvedSize,
      child: Center(
        child: buildTablerSvg(kind, resolvedSize, resolvedColor),
      ),
    );
  }
}

/// Prefix icon for [InputDecoration] — prevents the default 48×48 slot from
/// stretching custom SVG icons on web.
Widget corpusInputPrefixIcon(
  CorpusIconKind kind, {
  double size = 20,
  Color? color,
}) {
  return Padding(
    padding: const EdgeInsets.only(left: 12, right: 4),
    child: CorpusTablerIcon(kind, size: size, color: color),
  );
}

/// Shorthand for [CorpusTablerIcon].
Widget corpusIcon(
  CorpusIconKind kind, {
  Key? key,
  double? size,
  Color? color,
}) =>
    CorpusTablerIcon(kind, key: key, size: size, color: color);
