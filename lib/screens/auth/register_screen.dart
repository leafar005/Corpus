import 'package:flutter/material.dart';
import 'package:corpus/widgets/corpus_tabler_icon.dart';
import 'package:corpus/widgets/corpus_icon_kind.dart';
import '../../repositories/auth_repository.dart';
import '../../services/user_settings_service.dart';
import '../../theme/corpus_theme_extension.dart';
import '../../widgets/corpus_section_title.dart';

class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key, this.authRepository, this.settingsService});

  final AuthRepository? authRepository;
  final UserSettingsService? settingsService;

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  late final AuthRepository _authRepo = widget.authRepository ?? AuthRepository();
  late final UserSettingsService _settingsService =
      widget.settingsService ?? UserSettingsService();

  final _usernameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _isLoading = false;

  Future<void> _signUp() async {
    final username = _usernameController.text.trim();
    if (username.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('El nombre de usuario es obligatorio')),
      );
      return;
    }

    setState(() => _isLoading = true);
    try {
      await _settingsService.setMainTabIndex(0);

      final hasSession = await _authRepo.signUp(
        email: _emailController.text.trim(),
        password: _passwordController.text.trim(),
        username: username,
        emailRedirectTo: 'https://corpus-games.vercel.app',
      );

      if (!mounted) return;

      if (hasSession) {
        // Sesión activa: el usuario ya está logueado.
        // El AuthGate detectará el cambio y mostrará MainScreen.
        // Solo hacemos pop si esta pantalla fue empujada encima de otra.
        if (Navigator.of(context).canPop()) {
          Navigator.of(context).popUntil((route) => route.isFirst);
        }
      } else {
        // Confirmación de email requerida: avisamos y volvemos al login.
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Revisa tu correo y confirma tu cuenta para poder entrar.',
            ),
            backgroundColor: Colors.green,
            duration: Duration(seconds: 5),
          ),
        );
        Navigator.pop(context);
      }
    } on AuthRepositoryException catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(error.message),
            backgroundColor: Theme.of(context).colorScheme.error,
          ),
        );
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: const Text('Ocurrió un error inesperado'),
            backgroundColor: Theme.of(context).colorScheme.error,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  @override
  void dispose() {
    _usernameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ext = CorpusThemeExtension.of(context);
    return Scaffold(
      appBar: AppBar(title: const CorpusScreenTitle('Crear cuenta')),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 400),
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24.0),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  key: const Key('register_username_field'),
                  controller: _usernameController,
                  decoration: InputDecoration(
                    labelText: 'Nombre de usuario (ej: MasterChief99)',
                    prefixIcon: const CorpusTablerIcon(CorpusIconKind.Person),
                    border: OutlineInputBorder(borderRadius: ext.radiusMedium),
                  ),
                  textInputAction: TextInputAction.next,
                ),
                const SizedBox(height: 16),
                TextField(
                  key: const Key('register_email_field'),
                  controller: _emailController,
                  decoration: InputDecoration(
                    labelText: 'Correo electrónico',
                    prefixIcon: const CorpusTablerIcon(CorpusIconKind.Email),
                    border: OutlineInputBorder(borderRadius: ext.radiusMedium),
                  ),
                  keyboardType: TextInputType.emailAddress,
                  textInputAction: TextInputAction.next,
                ),
                const SizedBox(height: 16),
                TextField(
                  key: const Key('register_password_field'),
                  controller: _passwordController,
                  decoration: InputDecoration(
                    labelText: 'Contraseña (mínimo 6 caracteres)',
                    prefixIcon: const CorpusTablerIcon(CorpusIconKind.Lock),
                    border: OutlineInputBorder(borderRadius: ext.radiusMedium),
                  ),
                  obscureText: true,
                  textInputAction: TextInputAction.done,
                  onSubmitted: (_) => _signUp(),
                ),
                const SizedBox(height: 24),
                ElevatedButton(
                  onPressed: _isLoading ? null : _signUp,
                  style: ElevatedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 16),
                    shape: RoundedRectangleBorder(
                      borderRadius: ext.radiusMedium,
                    ),
                  ),
                  child: _isLoading
                      ? const CircularProgressIndicator()
                      : const Text(
                          'Completar registro',
                          style: TextStyle(fontSize: 16),
                        ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
