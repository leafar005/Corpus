import 'package:corpus/screens/design/design_screen.dart';
import 'package:corpus/theme/app_theme.dart';
import 'package:flutter/material.dart';

// Entrada aislada para comparar Fundamentos en release sin red ni sesión.
void main() => runApp(
  MaterialApp(
    theme: AppTheme.getLightTheme(Colors.deepPurpleAccent),
    darkTheme: AppTheme.getDarkTheme(Colors.deepPurpleAccent),
    home: const DesignScreen(),
  ),
);
