import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';

import 'config/api_config.dart';
import 'theme/app_theme.dart';
import 'providers/auth_provider.dart';
import 'providers/scanner_provider.dart';
import 'providers/stats_provider.dart';
import 'screens/home_screen.dart';
import 'screens/login_screen.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await ApiConfig.init(); // Initialize dynamic URL config

  runApp(
    MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => AuthProvider()),
        ChangeNotifierProxyProvider<AuthProvider, ScannerProvider>(
          create: (ctx) => ScannerProvider(ctx.read<AuthProvider>()),
          update: (_, auth, prev) => ScannerProvider(auth),
        ),
        ChangeNotifierProvider(create: (_) => StatsProvider()),
      ],
      child: const StaffApp(),
    ),
  );
}

class StaffApp extends StatelessWidget {
  const StaffApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'L\'OrdalTre.in Staff',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        brightness: Brightness.light,
        scaffoldBackgroundColor: AppColors.neutralMist,
        primaryColor: AppColors.tealDeep,
        colorScheme: const ColorScheme.light(
          primary: AppColors.tealDeep,
          secondary: AppColors.tealPrimary,
          surface: Colors.white,
          error: Color(0xFFEF4444),
        ),
        cardTheme: const CardThemeData(
          color: Colors.white,
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.all(Radius.circular(24)),
          ),
        ),
        textTheme: GoogleFonts.outfitTextTheme(ThemeData.light().textTheme).copyWith(
          displayLarge: GoogleFonts.outfit(color: AppColors.textDark),
          bodyLarge: GoogleFonts.outfit(color: AppColors.textMuted),
        ),
        useMaterial3: true,
      ),
      home: Consumer<AuthProvider>(
        builder: (context, auth, _) {
          if (auth.isLoading) {
            return const Scaffold(
              body: TealPeachBackdrop(
                child: Center(
                  child: CircularProgressIndicator(color: AppColors.tealDeep),
                ),
              ),
            );
          }
          return auth.isAuthenticated
              ? const HomeScreen()
              : const LoginScreen();
        },
      ),
    );
  }
}
