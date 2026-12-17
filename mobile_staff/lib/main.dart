import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';

import 'config/api_config.dart';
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
        scaffoldBackgroundColor: const Color(0xFFF4F7FA), // Very light cool grey/white
        primaryColor: const Color(0xFF64ADC4),
        colorScheme: const ColorScheme.light(
          primary: Color(0xFF64ADC4),
          secondary: Color(0xFF2C3E50),
          surface: Colors.white,
          error: Color(0xFFFF5E5E),
        ),
        cardTheme: const CardThemeData(
          color: Colors.white,
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.all(Radius.circular(24)),
          ),
        ),
        textTheme: GoogleFonts.outfitTextTheme(ThemeData.light().textTheme).copyWith(
          displayLarge: GoogleFonts.outfit(color: const Color(0xFF1E293B)),
          bodyLarge: GoogleFonts.outfit(color: const Color(0xFF475569)),
        ),
        useMaterial3: true,
      ),
      home: Consumer<AuthProvider>(
        builder: (context, auth, _) {
          if (auth.isLoading) {
            return const Scaffold(
              body: Center(
                child: CircularProgressIndicator(color: Color(0xFF64ADC4)),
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
