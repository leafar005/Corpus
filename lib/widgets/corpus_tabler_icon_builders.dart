import 'package:flutter/widgets.dart';
import 'corpus_icon_kind.dart';
import 'tabler_icons.dart' as tabler;

/// Filled "friends" composite — Tabler has no official `users-filled` icon.
Widget _friendsFilled(double s, Color color) {
  final frontSize = s * 0.75;
  final backSize = s * 0.55;
  final frontFilter = ColorFilter.mode(color, BlendMode.srcIn);
  final backFilter = ColorFilter.mode(
    color.withValues(alpha: color.a * 0.65),
    BlendMode.srcIn,
  );
  return SizedBox(
    width: s,
    height: s,
    child: Stack(
      clipBehavior: Clip.none,
      children: [
        Positioned(
          left: s * 0.05,
          top: s * 0.05,
          child: tabler.UserFilled(
            width: backSize,
            height: backSize,
            colorFilter: backFilter,
          ),
        ),
        Positioned(
          right: s * 0.05,
          bottom: s * 0.05,
          child: tabler.UserFilled(
            width: frontSize,
            height: frontSize,
            colorFilter: frontFilter,
          ),
        ),
      ],
    ),
  );
}

/// Gamepad-off composite — Tabler has no `device-gamepad-off` icon.
Widget _videogameAssetOff(double s, double sw, Color color, ColorFilter cf) {
  return SizedBox(
    width: s,
    height: s,
    child: Stack(
      alignment: Alignment.center,
      children: [
        tabler.DeviceGamepad(
          width: s,
          height: s,
          strokeWidth: sw,
          colorFilter: cf,
        ),
        Positioned.fill(
          child: CustomPaint(
            painter: _DiagonalSlashPainter(
              color: color,
              strokeWidth: (sw / 24.0) * s,
            ),
          ),
        ),
      ],
    ),
  );
}

class _DiagonalSlashPainter extends CustomPainter {
  final Color color;
  final double strokeWidth;

  const _DiagonalSlashPainter({
    required this.color,
    required this.strokeWidth,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..strokeWidth = strokeWidth
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(
      Offset(size.width * 0.14, size.height * 0.14),
      Offset(size.width * 0.86, size.height * 0.86),
      paint,
    );
  }

  @override
  bool shouldRepaint(covariant _DiagonalSlashPainter oldDelegate) =>
      oldDelegate.color != color || oldDelegate.strokeWidth != strokeWidth;
}

/// Raw Tabler SVG widgets tinted directly via [ColorFilter] without extra offscreen layers.
Widget buildTablerSvg(CorpusIconKind kind, double size, Color color) {
  const sw = 1.75;
  final s = size;
  final cf = ColorFilter.mode(color, BlendMode.srcIn);
  return switch (kind) {
    CorpusIconKind.accessTime => tabler.ClockFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.add => tabler.Plus(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.addCircleOutline => tabler.CirclePlus(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.addPhotoAlternate => tabler.PhotoPlus(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.allInclusive => tabler.Infinity(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.alternateEmail => tabler.At(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.arrowBack => tabler.ArrowLeft(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.arrowDownward => tabler.ArrowDown(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.arrowDropDown => tabler.ChevronDown(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.arrowForward => tabler.ArrowRight(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.arrowUpward => tabler.ArrowUp(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.articleOutlined => tabler.Article(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.autoAwesome => tabler.Sparkles(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.autoStories => tabler.Book(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.bell => tabler.BellFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.biotech => tabler.Vaccine(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.block => tabler.Ban(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.bookmark => tabler.BookmarkFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.bookmarkAddOutlined => tabler.BookmarkPlus(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.brightnessAuto => tabler.BrightnessAuto(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.broom => tabler.VacuumCleaner(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.brush => tabler.Brush(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.business => tabler.BuildingSkyscraper(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.calendarToday => tabler.Calendar(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.cameraAlt => tabler.CameraFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.cancel => tabler.X(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.cancelOutlined => tabler.CircleX(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.cancelRounded => tabler.CircleXFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.cancelScheduleSendRounded => tabler.CalendarX(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.catchingPokemon => tabler.Pokeball(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.category => tabler.Category(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.categoryOutlined => tabler.Category(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.chat => tabler.MessageFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.chatBubbleOutline => tabler.Message(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.chatBubbleRounded => tabler.MessageFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.check => tabler.Check(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.checkCircle => tabler.CircleCheckFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.chevronLeft => tabler.ChevronLeft(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.chevronRight => tabler.ChevronRight(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.clear => tabler.X(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.close => tabler.X(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.cloudDownload => tabler.CloudDownload(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.cloudRounded => tabler.Cloud(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.cloudUpload => tabler.CloudUpload(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.collectionsBookmarkOutlined => tabler.Bookmarks(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.colorize => tabler.ColorPicker(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.commentOutlined => tabler.Message(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.compass => tabler.CompassFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.computer => tabler.DeviceDesktop(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.darkMode => tabler.MoonFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.dashboardCustomizeOutlined => tabler.LayoutDashboard(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.delete => tabler.TrashFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.deleteOutline => tabler.Trash(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.descriptionOutlined => tabler.FileDescription(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.deviceUnknown => tabler.DeviceUnknown(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.devices => tabler.Devices(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.doNotDisturbAlt => tabler.BellOff(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.done => tabler.Check(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.dragHandle => tabler.GripVertical(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.edit => tabler.PencilFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.editCalendar => tabler.CalendarCog(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.editOutlined => tabler.Pencil(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.email => tabler.Mail(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.emailOutlined => tabler.Mail(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.emojiEvents => tabler.TrophyFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.emojiEventsOutlined => tabler.Trophy(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.error => tabler.CircleXFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.errorOutline => tabler.AlertCircle(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.eventAvailableOutlined => tabler.CalendarCheck(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.expandMore => tabler.ChevronDown(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.explore => tabler.CompassFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.extensionFilled => tabler.PuzzleFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.extensionOutlined => tabler.Puzzle(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.facebook => tabler.BrandFacebook(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.favorite => tabler.HeartFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.favoriteBorder => tabler.Heart(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.fileDownloadOutlined => tabler.Download(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.fileUploadOutlined => tabler.Upload(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.fireplace => tabler.Flame(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.flag => tabler.FlagFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.flutterDash => tabler.BrandFlutter(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.forum => tabler.Messages(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.gamepad => tabler.DeviceGamepadFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.groupRounded => _friendsFilled(s, color),
    CorpusIconKind.groupsOutlined => tabler.UsersGroup(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.helpOutline => tabler.HelpCircle(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.home => tabler.HomeFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.hourglassEmpty => tabler.Hourglass(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.inboxOutlined => tabler.Inbox(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.inboxRounded => tabler.Inbox(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.info => tabler.InfoCircleFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.infoOutline => tabler.InfoCircle(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.inventory2Outlined => tabler.Package(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.keyboardArrowDownRounded => tabler.ChevronDown(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.language => tabler.Language(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.libraryAddCheckOutlined => tabler.LibraryPlus(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.lightMode => tabler.SunFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.lightbulbOutline => tabler.Bulb(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.link => tabler.Link(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.liveTv => tabler.DeviceTv(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.localFireDepartment => tabler.FlameFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.localOffer => tabler.TagFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.localOfferOutlined => tabler.Tag(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.localPolice => tabler.Shield(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.lock => tabler.LockFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.lockOutline => tabler.Lock(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.lockResetRounded => tabler.LockAccess(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.login => tabler.Login(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.logout => tabler.Logout(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.markEmailReadRounded => tabler.MailOpened(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.memory => tabler.Cpu(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.menuBook => tabler.Book(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.moreVert => tabler.DotsVertical(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.musicNote => tabler.Music(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.notificationsActiveOutlined => tabler.BellRinging(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.notificationsNoneRounded => tabler.Bell(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.notificationsOutlined => tabler.Bell(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.notificationsRounded => tabler.BellFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.openInNew => tabler.ExternalLink(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.palette => tabler.PaletteFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.paletteOutlined => tabler.Palette(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.pause => tabler.PlayerPauseFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.pauseCircle => tabler.PlayerPause(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.pauseCircleOutline => tabler.PlayerPause(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.people => _friendsFilled(s, color),
    CorpusIconKind.person => tabler.User(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.personAdd => tabler.UserPlus(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.personRemoveOutlined => tabler.UserMinus(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.personRemoveRounded => tabler.UserMinus(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.pets => tabler.Paw(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.phoneAndroid => tabler.DeviceMobile(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.phoneIphone => tabler.DeviceMobile(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.pieChart => tabler.ChartPie(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.playArrowRounded => tabler.PlayerPlayFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.playCircleFill => tabler.PlayerPlayFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.plug => tabler.PlugConnected(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.plumbing => tabler.Tool(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.psychology => tabler.Brain(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.publicOutlined => tabler.World(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.rateReview => tabler.MessageCircle(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.rateReviewOutlined => tabler.MessageCircle(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.rateReviewRounded => tabler.MessageCircle(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.redeemOutlined => tabler.Gift(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.refresh => tabler.Refresh(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.removeCircleOutline => tabler.CircleMinus(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.replay => tabler.Repeat(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.reply => tabler.ArrowBackUp(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.replyOutlined => tabler.ArrowBackUp(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.restartAlt => tabler.Refresh(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.reviewsOutlined => tabler.MessageCircle(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.rocketLaunch => tabler.Rocket(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.schedule => tabler.Clock(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.science => tabler.Flask(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.screenshotMonitor => tabler.Screenshot(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.search => tabler.SearchFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.sellOutlined => tabler.Tag(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.send => tabler.Send(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.settings => tabler.SettingsFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.settingsOutlined => tabler.Settings(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.share => tabler.Share(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.shelves => tabler.LayoutGrid(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.shield => tabler.ShieldFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.smartphone => tabler.DeviceMobile(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.speed => tabler.Gauge(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.sportsEsports => tabler.DeviceGamepadFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.sportsEsportsOutlined => tabler.DeviceGamepad(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.star => tabler.StarFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.stars => tabler.Stars(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.storage => tabler.Database(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.store => tabler.BuildingStore(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.storefront => tabler.BuildingStore(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.tabletMac => tabler.DeviceTablet(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.tag => tabler.TagFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.thumbUp => tabler.ThumbUpFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.thumbUpAltOutlined => tabler.ThumbUp(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.timerOff => tabler.ClockOff(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.timerOutlined => tabler.Clock(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.trashX => tabler.TrashXFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.tune => tabler.AdjustmentsFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.tv => tabler.DeviceTv(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.userFilled => tabler.UserFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.users => _friendsFilled(s, color),
    CorpusIconKind.videoLibrary => tabler.Video(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.videogameAsset => tabler.DeviceGamepadFilled(width: s, height: s, colorFilter: cf),
    CorpusIconKind.videogameAssetOff => _videogameAssetOff(s, sw, color, cf),
    CorpusIconKind.videogameAssetOutlined => tabler.DeviceGamepad(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.viewCarouselOutlined => tabler.CarouselHorizontal(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.viewListOutlined => tabler.List(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.visibility => tabler.Eye(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.visibilityOff => tabler.EyeOff(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.warningAmberOutlined => tabler.AlertTriangle(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.warningAmberRounded => tabler.AlertTriangle(width: s, height: s, strokeWidth: sw, colorFilter: cf),
    CorpusIconKind.workspacePremium => tabler.Award(width: s, height: s, strokeWidth: sw, colorFilter: cf),
  };
}
