import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

class ApiConfig {
  static String? _manualUrl;

  /// Inisialisasi dari SharedPreferences (jika user pernah mengatur URL manual)
  static Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    _manualUrl = prefs.getString('api_base_url');
  }

  /// Simpan URL manual
  static Future<void> setManualUrl(String url) async {
    _manualUrl = url;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('api_base_url', url);
  }

  /// Hapus URL manual
  static Future<void> clearManualUrl() async {
    _manualUrl = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('api_base_url');
  }

  static String get baseUrl {
    if (_manualUrl != null && _manualUrl!.isNotEmpty) {
      return _manualUrl!;
    }
    
    // Auto-detect berdasarkan platform
    if (kIsWeb) {
      return 'http://localhost:5000'; // Web testing
    }
    
    if (Platform.isAndroid) {
      return 'http://10.0.2.2:5000'; // Android Emulator
    }
    
    return 'http://localhost:5000'; // Windows/iOS Desktop
  }

  static String get apiBase => '$baseUrl/api';

  // Auth
  static String get staffLogin => '$apiBase/auth/staff/login';

  // Staff endpoints
  static String get staffProfile => '$apiBase/staff/profile';
  static String get staffCheckins => '$apiBase/staff/checkins';
  static String get staffStats => '$apiBase/staff/stats';
  static String get staffEvents => '$apiBase/staff/events';
  static String get staffCheckin => '$apiBase/staff/checkin';
  static String get staffSync => '$apiBase/staff/sync';

  // Timeouts
  static const Duration connectionTimeout = Duration(seconds: 10);
  static const Duration receiveTimeout = Duration(seconds: 15);

  // Scanner
  static const Duration scanCooldown = Duration(seconds: 3);
  static const int maxRecentScansCache = 10;
}
