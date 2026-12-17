import 'package:flutter/material.dart';
import '../config/api_config.dart';
import '../models/checkin_result.dart';
import '../services/scanner_service.dart';
import 'auth_provider.dart';

class ScannerProvider extends ChangeNotifier {
  final AuthProvider authProvider;
  
  bool _isProcessing = false;
  CheckinResult? _lastResult;
  String? _lastScannedCode;
  DateTime? _lastScanTime;

  bool get isProcessing => _isProcessing;
  CheckinResult? get lastResult => _lastResult;

  ScannerProvider(this.authProvider);

  Future<CheckinResult?> processScan(String qrCode) async {
    if (_isProcessing) return null;
    
    // Cooldown check
    final now = DateTime.now();
    if (_lastScannedCode == qrCode && _lastScanTime != null) {
      if (now.difference(_lastScanTime!) < ApiConfig.scanCooldown) {
        return null; // Ignore scan during cooldown
      }
    }

    final staffId = authProvider.staff?.staffId;
    if (staffId == null) return null;

    _isProcessing = true;
    _lastScannedCode = qrCode;
    _lastScanTime = now;
    notifyListeners();

    try {
      _lastResult = await ScannerService.checkinTicket(qrCode, staffId);
    } catch (e) {
      _lastResult = CheckinResult(
        success: false,
        statusCode: 'ERROR',
        message: 'Terjadi kesalahan sistem',
      );
    } finally {
      _isProcessing = false;
      notifyListeners();
    }
    
    return _lastResult;
  }
  
  void clearResult() {
    _lastResult = null;
    notifyListeners();
  }
}
