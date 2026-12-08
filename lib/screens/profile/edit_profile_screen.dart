import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:corpus/globals.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import '../../widgets/corpus_network_image.dart';
import '../../widgets/corpus_user_avatar.dart';
import 'package:image_cropper/image_cropper.dart';
import 'package:image_picker/image_picker.dart';
import '../../repositories/auth_repository.dart';
import '../../repositories/profile_repository.dart';
import 'package:corpus/routes/app_navigation_controller.dart';
import 'package:corpus/routes/corpus_router.dart';
import 'package:corpus/utils/igdb_constants.dart';
import '../../utils/image_compressor.dart';
import '../../utils/validation_utils.dart';
import '../../utils/web_js.dart';
import '../../theme/corpus_theme_extension.dart';
import '../../widgets/corpus_section_title.dart';

/// Resultado tipado devuelto por [EditProfileScreen] al guardar cambios.
class EditProfileResult {
  const EditProfileResult({
    required this.userProfile,
    required this.hallOfFame,
  });

  final Map<String, dynamic> userProfile;
  final List<Map<String, dynamic>?> hallOfFame;
}

class EditProfileScreen extends StatefulWidget {
  final Map<String, dynamic> userProfile;
  final List<Map<String, dynamic>?> hallOfFame;
  final AuthRepository? authRepository;
  final ProfileRepository? profileRepository;

  const EditProfileScreen({
    super.key,
    required this.userProfile,
    required this.hallOfFame,
    this.authRepository,
    this.profileRepository,
  });

  /// Desktop native always uses immediate drag; Web uses immediate drag only
  /// on desktop platforms with desktop viewport widths so mobile WebKit/touch
  /// keeps [ReorderableDelayedDragStartListener].
  static bool isDesktopDragEnvironment({
    required bool isWeb,
    required TargetPlatform platform,
    required double screenWidth,
  }) {
    final isDesktopPlatform =
        platform == TargetPlatform.macOS ||
        platform == TargetPlatform.windows ||
        platform == TargetPlatform.linux;
    return isDesktopPlatform && (!isWeb || screenWidth > kDesktopBreakpoint);
  }

  @override
  State<EditProfileScreen> createState() => _EditProfileScreenState();
}

class _EditProfileScreenState extends State<EditProfileScreen> {
  final _formKey = GlobalKey<FormState>();
  late final AuthRepository _authRepo =
      widget.authRepository ?? AuthRepository();
  late final ProfileRepository _profileRepo =
      widget.profileRepository ?? ProfileRepository();
  late TextEditingController _usernameController;
  late TextEditingController _displayNameController;
  late TextEditingController _bioController;
  late TextEditingController _emailController;
  List<String> _selectedPlatforms = [];
  final List<String> _allPlatforms = [
    'pc',
    'playstation',
    'xbox',
    'switch',
    'switch2',
    'wii',
    'wiiu',
    '3ds',
    'ds',
    'mac',
    'android',
  ];
  late List<Map<String, dynamic>?> _localHallOfFame;
  final ScrollController _platformsScrollController = ScrollController();

  bool _isLoading = false;
  bool _isPickingImage = false;

  // Local state for UI preview before saving
  String? _avatarUrl;
  String? _bannerUrl;

  // Local bytes if user selects a new image
  Uint8List? _newAvatarBytes;
  String? _newAvatarExt;
  String? _newAvatarContentType;
  Uint8List? _newBannerBytes;
  String? _newBannerExt;
  String? _newBannerContentType;

  @override
  void initState() {
    super.initState();
    _usernameController = TextEditingController(
      text: widget.userProfile['username'] ?? '',
    );
    _displayNameController = TextEditingController(
      text:
          widget.userProfile['display_name'] ??
          widget.userProfile['username'] ??
          '',
    );
    _bioController = TextEditingController(
      text: widget.userProfile['bio'] ?? '',
    );
    _emailController = TextEditingController(
      text: _authRepo.currentUserEmail ?? '',
    );
    _selectedPlatforms = List<String>.from(
      widget.userProfile['platforms'] ?? [],
    );
    _localHallOfFame = List.from(widget.hallOfFame);

    // Reordenar _allPlatforms para que los seleccionados aparezcan primero en su orden guardado
    for (final p in _selectedPlatforms.reversed) {
      if (_allPlatforms.contains(p)) {
        _allPlatforms.remove(p);
        _allPlatforms.insert(0, p);
      }
    }

    _avatarUrl = widget.userProfile['avatar_url'];
    _bannerUrl = widget.userProfile['banner_url'];
  }

  @override
  void dispose() {
    _platformsScrollController.dispose();
    _usernameController.dispose();
    _displayNameController.dispose();
    _bioController.dispose();
    _emailController.dispose();
    super.dispose();
  }

  Future<void> _refreshHallOfFame() async {
    final userId = _authRepo.currentUserId;
    if (userId == null) return;
    try {
      final hallOfFameList = await _profileRepo.fetchParsedHallOfFame(userId);
      if (mounted) {
        setState(() {
          _localHallOfFame = hallOfFameList;
        });
      }
    } catch (e) {
      debugPrint('[CORPUS] Error refrescando Hall of fame: $e');
    }
  }

  Future<void> _pickImage(bool isAvatar) async {
    if (_isPickingImage || _isLoading) return;
    _isPickingImage = true;
    try {
      final ImagePicker picker = ImagePicker();
      final XFile? image = await picker.pickImage(
        source: ImageSource.gallery,
        maxWidth: 1600,
      );

      if (image != null) {
        if (!mounted) return;
        final cropperLoaded = await ensureCropperJsLoaded();
        if (!mounted) return;
        if (!cropperLoaded) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text(
                'No se pudo cargar el editor de recorte. Revisa tu conexión e inténtalo de nuevo.',
              ),
            ),
          );
          return;
        }
        final croppedFile = await ImageCropper().cropImage(
          sourcePath: image.path,
          aspectRatio: isAvatar
              ? const CropAspectRatio(ratioX: 1, ratioY: 1)
              : const CropAspectRatio(ratioX: 3, ratioY: 1),
          uiSettings: [
            AndroidUiSettings(
              toolbarTitle: isAvatar ? 'Recortar Perfil' : 'Recortar Banner',
              toolbarColor: Theme.of(context).colorScheme.surface,
              toolbarWidgetColor: Theme.of(context).colorScheme.onSurface,
              initAspectRatio: isAvatar
                  ? CropAspectRatioPreset.square
                  : CropAspectRatioPreset.original,
              lockAspectRatio: true,
              hideBottomControls:
                  true, // Oculta controles de zoom/rotar en Android
            ),
            IOSUiSettings(
              title: isAvatar ? 'Recortar Perfil' : 'Recortar Banner',
              aspectRatioLockEnabled: true,
            ),
            WebUiSettings(
              context: context,
              presentStyle: WebPresentStyle.page,
              customRouteBuilder: (cropper, initCropper, crop, rotate, scale) {
                return MaterialPageRoute<String>(
                  builder: (_) => _WebCropperPage(
                    cropper: cropper,
                    initCropper: initCropper,
                    crop: crop,
                  ),
                );
              },
            ),
          ],
        );
        if (!mounted) return;

        if (croppedFile != null) {
          final compressed = await ImageCompressor.compressImageWithMeta(
            XFile(croppedFile.path),
          );
          if (!mounted) return;

          setState(() {
            if (isAvatar) {
              _newAvatarBytes = compressed.bytes;
              _newAvatarExt = compressed.extension;
              _newAvatarContentType = compressed.contentType;
            } else {
              _newBannerBytes = compressed.bytes;
              _newBannerExt = compressed.extension;
              _newBannerContentType = compressed.contentType;
            }
          });
        }
      }
    } catch (e) {
      debugPrint('[EditProfile] Error seleccionando/recortando imagen: $e');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              friendlyErrorMessage(
                e,
                fallback: 'No se pudo procesar la imagen seleccionada.',
              ),
            ),
          ),
        );
      }
    } finally {
      if (mounted) _isPickingImage = false;
    }
  }

  Future<String> _uploadImageToStorage(
    String bucket,
    Uint8List bytes,
    String ext,
    String? contentType,
  ) {
    return _profileRepo.uploadProfileImage(
      bucket: bucket,
      bytes: bytes,
      ext: ext,
      contentType: contentType,
    );
  }

  Future<void> _saveProfile() async {
    if (_isLoading || !_formKey.currentState!.validate()) return;

    setState(() => _isLoading = true);

    try {
      final userId = _authRepo.currentUserId;
      if (userId == null) {
        if (mounted) setState(() => _isLoading = false);
        return;
      }
      final newUsername = _usernameController.text.trim();
      final newDisplayName = _displayNameController.text.trim();
      final newBio = _bioController.text.trim();
      final newEmail = _emailController.text.trim();

      final previousAvatarUrl = _avatarUrl;
      final previousBannerUrl = _bannerUrl;

      // Upload images if changed (throws on error so save aborts rather than lying)
      String? finalAvatarUrl = _avatarUrl;
      if (_newAvatarBytes != null && _newAvatarExt != null) {
        finalAvatarUrl = await _uploadImageToStorage(
          'avatars',
          _newAvatarBytes!,
          _newAvatarExt!,
          _newAvatarContentType,
        );
      }

      String? finalBannerUrl = _bannerUrl;
      if (_newBannerBytes != null && _newBannerExt != null) {
        finalBannerUrl = await _uploadImageToStorage(
          'banners',
          _newBannerBytes!,
          _newBannerExt!,
          _newBannerContentType,
        );
      }

      // Check if username is already taken by someone else
      if (newUsername != widget.userProfile['username']) {
        final taken = await _profileRepo.isUsernameTaken(
          newUsername,
          excludeUserId: userId,
        );

        if (taken) {
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(
                content: Text('Ese nombre de usuario ya está en uso.'),
              ),
            );
            setState(() => _isLoading = false);
          }
          return;
        }
      }

      // Actualizar Email en Auth si cambió
      final currentEmail = _authRepo.currentUserEmail;
      if (currentEmail != null && newEmail != currentEmail) {
        await _authRepo.updateEmail(newEmail);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text(
                'Revisa tu bandeja de entrada para confirmar el nuevo email.',
              ),
            ),
          );
        }
      }

      // Update DB
      final normalizedDisplayName = newDisplayName.isEmpty
          ? newUsername
          : newDisplayName;
      await _profileRepo.updateProfile(
        username: newUsername,
        displayName: normalizedDisplayName,
        bio: newBio,
        platforms: _selectedPlatforms,
        avatarUrl: finalAvatarUrl,
        bannerUrl: finalBannerUrl,
      );

      if (previousAvatarUrl != null && previousAvatarUrl != finalAvatarUrl) {
        unawaited(
          _profileRepo.deleteProfileImageByUrl(
            bucket: 'avatars',
            publicUrl: previousAvatarUrl,
          ),
        );
      }
      if (previousBannerUrl != null && previousBannerUrl != finalBannerUrl) {
        unawaited(
          _profileRepo.deleteProfileImageByUrl(
            bucket: 'banners',
            publicUrl: previousBannerUrl,
          ),
        );
      }

      final updatedProfile = Map<String, dynamic>.from(widget.userProfile)
        ..['username'] = newUsername
        ..['display_name'] = normalizedDisplayName
        ..['bio'] = newBio
        ..['platforms'] = List<String>.from(_selectedPlatforms)
        ..['avatar_url'] = finalAvatarUrl
        ..['banner_url'] = finalBannerUrl;

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Perfil guardado correctamente')),
        );
        Navigator.pop(
          context,
          EditProfileResult(
            userProfile: updatedProfile,
            hallOfFame: List<Map<String, dynamic>?>.from(_localHallOfFame),
          ),
        );
        AppNavigationController.instance
            .syncBrowserHistoryAfterProgrammaticPop();
      }
    } catch (e) {
      debugPrint('[CORPUS DEBUG] Error saving profile: $e');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              friendlyErrorMessage(
                e,
                fallback: 'No se pudo guardar el perfil. Inténtalo de nuevo.',
              ),
            ),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ext = CorpusThemeExtension.of(context);
    final screenWidth = MediaQuery.sizeOf(context).width;
    final bannerHeight = (screenWidth / 3).clamp(120.0, 340.0);
    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(
        title: const CorpusScreenTitle('Editar Perfil'),
        backgroundColor: Colors.transparent,
        elevation: 0,
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : SingleChildScrollView(
              child: Form(
                key: _formKey,
                child: Column(
                  children: [
                    // BANNER & AVATAR EDIT
                    Stack(
                      clipBehavior: Clip.none,
                      alignment: Alignment.bottomCenter,
                      children: [
                        // BANNER
                        GestureDetector(
                          onTap: () => _pickImage(false),
                          child: Container(
                            height: bannerHeight,
                            width: double.infinity,
                            decoration: BoxDecoration(
                              color: Theme.of(context).colorScheme.surface,
                              gradient:
                                  _bannerUrl == null && _newBannerBytes == null
                                  ? LinearGradient(
                                      colors: [
                                        Colors.deepPurple.shade800,
                                        Colors.red.shade900,
                                      ],
                                    )
                                  : null,
                              image: _newBannerBytes != null
                                  ? DecorationImage(
                                      image: ResizeImage.resizeIfNeeded(
                                        1200,
                                        null,
                                        MemoryImage(_newBannerBytes!),
                                      ),
                                      fit: BoxFit.cover,
                                    )
                                  : null,
                            ),
                            clipBehavior: Clip.antiAlias,
                            child: Stack(
                              fit: StackFit.expand,
                              children: [
                                if (_newBannerBytes == null &&
                                    _bannerUrl != null &&
                                    _bannerUrl!.isNotEmpty)
                                  CorpusNetworkImage(
                                    url: _bannerUrl,
                                    fit: BoxFit.cover,
                                    cacheWidth: 1200,
                                  ),
                                // Degradado oscuro para que resalte la cámara y se funda bien
                                Container(
                                  decoration: BoxDecoration(
                                    gradient: LinearGradient(
                                      begin: Alignment.bottomCenter,
                                      end: Alignment.topCenter,
                                      colors: [
                                        Theme.of(context)
                                            .scaffoldBackgroundColor
                                            .withValues(alpha: 0.54),
                                        Colors.transparent,
                                      ],
                                    ),
                                  ),
                                ),
                                // Icono de la cámara elevado (alineado más arriba del centro)
                                Align(
                                  alignment: const Alignment(
                                    0,
                                    -0.4,
                                  ), // Elevado respecto al centro
                                  child: CircleAvatar(
                                    backgroundColor: Theme.of(context)
                                        .scaffoldBackgroundColor
                                        .withValues(alpha: 0.54),
                                    radius: 24,
                                    child: const CorpusTablerIcon(CorpusIconKind.cameraAlt,
                                      size: 24,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),

                        // AVATAR
                        Positioned(
                          bottom: -40,
                          child: GestureDetector(
                            onTap: () => _pickImage(true),
                            child: Container(
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                border: Border.all(
                                  color: Theme.of(
                                    context,
                                  ).scaffoldBackgroundColor,
                                  width: 4,
                                ),
                              ),
                              child: Stack(
                                alignment: Alignment.center,
                                children: [
                                  if (_newAvatarBytes != null)
                                    CircleAvatar(
                                      radius: 50,
                                      backgroundColor: Theme.of(
                                        context,
                                      ).colorScheme.surfaceContainerHighest,
                                      backgroundImage:
                                          ResizeImage.resizeIfNeeded(
                                            300,
                                            null,
                                            MemoryImage(_newAvatarBytes!),
                                          ),
                                    )
                                  else
                                    CorpusUserAvatar(
                                      url: _avatarUrl,
                                      radius: 50,
                                      fallbackIconSize: 50,
                                    ),
                                  Container(
                                    padding: const EdgeInsets.all(6),
                                    decoration: BoxDecoration(
                                      color: Theme.of(context)
                                          .scaffoldBackgroundColor
                                          .withValues(alpha: 0.54),
                                      shape: BoxShape.circle,
                                    ),
                                    child: const CorpusTablerIcon(CorpusIconKind.cameraAlt,
                                      size: 24,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),

                    Center(
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 800),
                        child: Column(
                          children: [
                            const SizedBox(height: 60),

                            _buildHallOfFameEditor(),
                            const SizedBox(height: 40),

                            // USERNAME FIELD
                            Padding(
                              padding: const EdgeInsets.all(16.0),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'Nombre a mostrar (Público)',
                                    style: TextStyle(
                                      color: Theme.of(
                                        context,
                                      ).colorScheme.onSurfaceVariant,
                                      fontSize: 14,
                                    ),
                                  ),
                                  const SizedBox(height: 8),
                                  TextFormField(
                                    controller: _displayNameController,

                                    decoration: InputDecoration(
                                      filled: true,
                                      fillColor: Theme.of(
                                        context,
                                      ).colorScheme.surface,
                                      prefixIcon: CorpusTablerIcon(CorpusIconKind.person,
                                        color: Theme.of(
                                          context,
                                        ).colorScheme.onSurfaceVariant,
                                      ),
                                      border: OutlineInputBorder(
                                        borderRadius: ext.radiusMedium,
                                        borderSide: BorderSide.none,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(height: 24),

                                  Text(
                                    'Nombre de usuario (Único)',
                                    style: TextStyle(
                                      color: Theme.of(
                                        context,
                                      ).colorScheme.onSurfaceVariant,
                                      fontSize: 14,
                                    ),
                                  ),
                                  const SizedBox(height: 8),
                                  TextFormField(
                                    controller: _usernameController,

                                    decoration: InputDecoration(
                                      filled: true,
                                      fillColor: Theme.of(
                                        context,
                                      ).colorScheme.surface,
                                      prefixIcon: CorpusTablerIcon(CorpusIconKind.alternateEmail,
                                        color: Theme.of(
                                          context,
                                        ).colorScheme.onSurfaceVariant,
                                      ),
                                      border: OutlineInputBorder(
                                        borderRadius: ext.radiusMedium,
                                        borderSide: BorderSide.none,
                                      ),
                                    ),
                                    validator: validateUsername,
                                  ),
                                  const SizedBox(height: 24),

                                  Text(
                                    'Correo Electrónico (Inicio de sesión)',
                                    style: TextStyle(
                                      color: Theme.of(
                                        context,
                                      ).colorScheme.onSurfaceVariant,
                                      fontSize: 14,
                                    ),
                                  ),
                                  const SizedBox(height: 8),
                                  TextFormField(
                                    controller: _emailController,

                                    keyboardType: TextInputType.emailAddress,
                                    decoration: InputDecoration(
                                      filled: true,
                                      fillColor: Theme.of(
                                        context,
                                      ).colorScheme.surface,
                                      prefixIcon: CorpusTablerIcon(CorpusIconKind.email,
                                        color: Theme.of(
                                          context,
                                        ).colorScheme.onSurfaceVariant,
                                      ),
                                      border: OutlineInputBorder(
                                        borderRadius: ext.radiusMedium,
                                        borderSide: BorderSide.none,
                                      ),
                                    ),
                                    validator: validateEmail,
                                  ),
                                  const SizedBox(height: 24),

                                  Text(
                                    'Biografía',
                                    style: TextStyle(
                                      color: Theme.of(
                                        context,
                                      ).colorScheme.onSurfaceVariant,
                                      fontSize: 14,
                                    ),
                                  ),
                                  const SizedBox(height: 8),
                                  TextFormField(
                                    controller: _bioController,

                                    maxLines: 3,
                                    maxLength: 150,
                                    decoration: InputDecoration(
                                      filled: true,
                                      fillColor: Theme.of(
                                        context,
                                      ).colorScheme.surface,
                                      border: OutlineInputBorder(
                                        borderRadius: ext.radiusMedium,
                                        borderSide: BorderSide.none,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(height: 24),

                                  Text(
                                    'Plataformas (Mantén pulsado para ordenar)',
                                    style: TextStyle(
                                      color: Theme.of(
                                        context,
                                      ).colorScheme.onSurfaceVariant,
                                      fontSize: 14,
                                    ),
                                  ),
                                  const SizedBox(height: 12),
                                  SizedBox(
                                    height: 75,
                                    child: Scrollbar(
                                      controller: _platformsScrollController,
                                      thumbVisibility: true,
                                      child: Padding(
                                        padding: const EdgeInsets.only(
                                          bottom: 15.0,
                                        ),
                                        child: ReorderableListView(
                                          scrollController:
                                              _platformsScrollController,
                                          scrollDirection: Axis.horizontal,
                                          buildDefaultDragHandles: false,
                                          onReorderItem: (oldIndex, newIndex) {
                                            setState(() {
                                              if (oldIndex < newIndex) {
                                                newIndex -= 1;
                                              }
                                              final String item = _allPlatforms
                                                  .removeAt(oldIndex);
                                              _allPlatforms.insert(
                                                newIndex,
                                                item,
                                              );

                                              // Reordenar también la lista de seleccionados basándose en este nuevo orden general
                                              _selectedPlatforms.sort(
                                                (a, b) => _allPlatforms
                                                    .indexOf(a)
                                                    .compareTo(
                                                      _allPlatforms.indexOf(b),
                                                    ),
                                              );
                                            });
                                          },
                                          children: _allPlatforms.asMap().entries.map((
                                            entry,
                                          ) {
                                            final int index = entry.key;
                                            final String p = entry.value;
                                            Widget child;
                                            switch (p) {
                                              case 'pc':
                                                child = _buildPlatformBadge(
                                                  'pc',
                                                  Theme.of(context)
                                                      .colorScheme
                                                      .onSurfaceVariant,
                                                  icon: CorpusIconKind.computer,
                                                );
                                                break;
                                              case 'playstation':
                                                child = _buildPlatformBadge(
                                                  'playstation',
                                                  Colors.blue,
                                                  imagePath:
                                                      'assets/images/playstation.png',
                                                );
                                                break;
                                              case 'xbox':
                                                child = _buildPlatformBadge(
                                                  'xbox',
                                                  Colors.green,
                                                  imagePath:
                                                      'assets/images/xbox.png',
                                                );
                                                break;
                                              case 'switch':
                                                child = _buildPlatformBadge(
                                                  'switch',
                                                  Colors.red,
                                                  imagePath:
                                                      'assets/images/switch.png',
                                                );
                                                break;
                                              case 'switch2':
                                                child = _buildPlatformBadge(
                                                  'switch2',
                                                  Colors.red,
                                                  imagePath:
                                                      'assets/images/switch2.png',
                                                );
                                                break;
                                              case 'wii':
                                                child = _buildPlatformBadge(
                                                  'wii',
                                                  Theme.of(context)
                                                      .colorScheme
                                                      .onSurfaceVariant,
                                                  imagePath:
                                                      'assets/images/wii.png',
                                                );
                                                break;
                                              case 'wiiu':
                                                child = _buildPlatformBadge(
                                                  'wiiu',
                                                  const Color(0xFF009AC7),
                                                  imagePath:
                                                      'assets/images/wiiu.png',
                                                );
                                                break;
                                              case '3ds':
                                                child = _buildPlatformBadge(
                                                  '3ds',
                                                  const Color(0xFFCE181E),
                                                  imagePath:
                                                      'assets/images/3ds.png',
                                                );
                                                break;
                                              case 'ds':
                                                child = _buildPlatformBadge(
                                                  'ds',
                                                  Theme.of(context)
                                                      .colorScheme
                                                      .onSurfaceVariant,
                                                  imagePath:
                                                      'assets/images/ds.png',
                                                );
                                                break;
                                              case 'mac':
                                                child = _buildPlatformBadge(
                                                  'mac',
                                                  Theme.of(context)
                                                      .colorScheme
                                                      .onSurfaceVariant,
                                                  imagePath:
                                                      'assets/images/mac.png',
                                                );
                                                break;
                                              case 'android':
                                                child = _buildPlatformBadge(
                                                  'android',
                                                  const Color(0xFF3DDC84),
                                                  imagePath:
                                                      'assets/images/android.png',
                                                );
                                                break;
                                              default:
                                                child = Container();
                                            }

                                            final isDesktop =
                                                EditProfileScreen
                                                    .isDesktopDragEnvironment(
                                                      isWeb: kIsWeb,
                                                      platform:
                                                          defaultTargetPlatform,
                                                      screenWidth: screenWidth,
                                                    );

                                            if (isDesktop) {
                                              return ReorderableDragStartListener(
                                                key: ValueKey(p),
                                                index: index,
                                                child: child,
                                              );
                                            } else {
                                              return ReorderableDelayedDragStartListener(
                                                key: ValueKey(p),
                                                index: index,
                                                child: child,
                                              );
                                            }
                                          }).toList(),
                                        ),
                                      ),
                                    ),
                                  ),

                                  const SizedBox(height: 40),

                                  SizedBox(
                                    width: double.infinity,
                                    child: ElevatedButton(
                                      onPressed: _saveProfile,
                                      style: ElevatedButton.styleFrom(
                                        backgroundColor: Theme.of(
                                          context,
                                        ).colorScheme.primary,
                                        foregroundColor: Colors.white,
                                        padding: const EdgeInsets.symmetric(
                                          vertical: 16,
                                        ),
                                        shape: RoundedRectangleBorder(
                                          borderRadius: BorderRadius.circular(
                                            12,
                                          ),
                                        ),
                                      ),
                                      child: const Text(
                                        'Guardar Cambios',
                                        style: TextStyle(
                                          fontSize: 16,
                                          fontWeight: FontWeight.bold,
                                        ),
                                      ),
                                    ),
                                  ),
                                  SizedBox(
                                    height:
                                        MediaQuery.paddingOf(context).bottom +
                                        20,
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
    );
  }

  Widget _buildPlatformBadge(
    String platform,
    Color activeColor, {
    CorpusIconKind? icon,
    String? imagePath,
    Key? key,
  }) {
    final isSelected = _selectedPlatforms.contains(platform);
    return GestureDetector(
      key: key,
      onTap: () {
        setState(() {
          if (isSelected) {
            _selectedPlatforms.remove(platform);
          } else {
            _selectedPlatforms.add(platform);
          }
        });
      },
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 300),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: isSelected
              ? activeColor.withValues(alpha: 0.2)
              : Theme.of(context).colorScheme.surface,
          border: Border.all(
            color: isSelected ? activeColor : Colors.transparent,
            width: 2,
          ),
          shape: BoxShape.circle,
        ),
        child: imagePath != null
            ? Image.asset(
                imagePath,
                width: 30,
                height: 30,
                color: isSelected
                    ? activeColor
                    : Theme.of(context).colorScheme.onSurfaceVariant,
              )
            : CorpusTablerIcon(icon!,
                color: isSelected
                    ? activeColor
                    : Theme.of(context).colorScheme.onSurfaceVariant,
                size: 30,
              ),
      ),
    );
  }

  Widget _buildHallOfFameEditor() {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16.0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Hall of Fame (Toca para editar)',
            style: TextStyle(
              color: Theme.of(context).colorScheme.onSurfaceVariant,
              fontSize: 14,
            ),
          ),
          const SizedBox(height: 12),
          Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 500),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: List.generate(5, (index) {
                  final game = _localHallOfFame[index];
                  final isNumberOne = index == 2;

                  return Expanded(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 4.0),
                      child: AspectRatio(
                        aspectRatio: IgdbConstants.coverAspectRatio,
                        child: Stack(
                          clipBehavior: Clip.none,
                          children: [
                            if (isNumberOne)
                              Positioned(
                                top: -4,
                                bottom: -4,
                                left: -4,
                                right: -4,
                                child: Container(
                                  decoration: BoxDecoration(
                                    borderRadius: BorderRadius.circular(10),
                                    border: Border.all(
                                      color: Colors.amber,
                                      width: 3,
                                    ),
                                    boxShadow: [
                                      BoxShadow(
                                        color: Colors.amber.withValues(
                                          alpha: 0.4,
                                        ),
                                        blurRadius: 10,
                                        spreadRadius: 1,
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            Positioned.fill(
                              child: MouseRegion(
                                cursor: SystemMouseCursors.click,
                                child: GestureDetector(
                                  onTap: () {
                                    context
                                        .pushHallOfFameSelector(index + 1)
                                        .then((updated) {
                                          if (mounted && updated == true) {
                                            _refreshHallOfFame();
                                          }
                                        });
                                  },
                                  child: Container(
                                    decoration: BoxDecoration(
                                      color: Theme.of(
                                        context,
                                      ).colorScheme.surfaceContainerHighest,
                                      borderRadius: BorderRadius.circular(7),
                                    ),
                                    child:
                                        game != null &&
                                            game['cover_url'] != null
                                        ? ClipRRect(
                                            borderRadius: BorderRadius.circular(
                                              7,
                                            ),
                                            child: CorpusNetworkImage(
                                              url: game['cover_url']?.toString(),
                                              cacheWidth: 240,
                                              fit: BoxFit.cover,
                                              width: double.infinity,
                                              height: double.infinity,
                                            ),
                                          )
                                        : Center(
                                            child: CorpusTablerIcon(CorpusIconKind.add,
                                              color: isNumberOne
                                                  ? Colors.amber.withValues(
                                                      alpha: 0.8,
                                                    )
                                                  : Theme.of(context)
                                                        .colorScheme
                                                        .onSurfaceVariant,
                                            ),
                                          ),
                                  ),
                                ),
                              ),
                            ),
                            if (game != null)
                              Positioned(
                                top: -6,
                                right: -6,
                                child: MouseRegion(
                                  cursor: SystemMouseCursors.click,
                                  child: GestureDetector(
                                    onTap: () async {
                                      if (_authRepo.currentUserId == null) {
                                        return;
                                      }
                                      try {
                                        await _profileRepo.removeHallOfFameSlot(
                                          index + 1,
                                        );
                                        if (mounted) {
                                          _refreshHallOfFame();
                                        }
                                      } catch (e) {
                                        debugPrint(
                                          '[EditProfile] Error quitando HOF: $e',
                                        );
                                        if (mounted) {
                                          ScaffoldMessenger.of(
                                            context,
                                          ).showSnackBar(
                                            SnackBar(
                                              content: Text(
                                                friendlyErrorMessage(
                                                  e,
                                                  fallback:
                                                      'No se pudo vaciar el hueco del Hall of Fame.',
                                                ),
                                              ),
                                            ),
                                          );
                                        }
                                      }
                                    },
                                    child: Container(
                                      decoration: BoxDecoration(
                                        color: Theme.of(
                                          context,
                                        ).colorScheme.error,
                                        shape: BoxShape.circle,
                                      ),
                                      padding: const EdgeInsets.all(4),
                                      child: CorpusTablerIcon(CorpusIconKind.close,
                                        size: 14,
                                        color: Theme.of(
                                          context,
                                        ).colorScheme.onError,
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ),
                  );
                }),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _WebCropperPage extends StatefulWidget {
  final Widget cropper;
  final void Function() initCropper;
  final Future<String?> Function() crop;

  const _WebCropperPage({
    required this.cropper,
    required this.initCropper,
    required this.crop,
  });

  @override
  State<_WebCropperPage> createState() => _WebCropperPageState();
}

class _WebCropperPageState extends State<_WebCropperPage> {
  bool _processing = false;

  @override
  void initState() {
    super.initState();
    widget.initCropper();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          icon: const CorpusTablerIcon(CorpusIconKind.arrowBack),
          onPressed: _processing
              ? null
              : () {
                  Navigator.of(context).pop();
                  AppNavigationController.instance
                      .syncBrowserHistoryAfterProgrammaticPop();
                },
        ),
        title: const Text('Recortar Imagen'),
        actions: [
          if (_processing)
            const Center(
              child: Padding(
                padding: EdgeInsets.all(16.0),
                child: SizedBox(
                  width: 24,
                  height: 24,
                  child: CircularProgressIndicator(strokeWidth: 2),
                ),
              ),
            )
          else
            IconButton(
              icon: const CorpusTablerIcon(CorpusIconKind.done),
              onPressed: () async {
                if (_processing) return;
                setState(() => _processing = true);
                try {
                  final result = await widget.crop();
                  if (!context.mounted) return;
                  Navigator.of(context).pop(result);
                  AppNavigationController.instance
                      .syncBrowserHistoryAfterProgrammaticPop();
                } catch (e) {
                  debugPrint('[WebCropperPage] Error recortando: $e');
                  if (mounted) {
                    setState(() => _processing = false);
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('No se pudo recortar la imagen.'),
                      ),
                    );
                  }
                }
              },
            ),
        ],
      ),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24.0),
          child: widget.cropper,
        ),
      ),
    );
  }
}
