import 'package:flutter/material.dart';
import '../models/scan_history.dart';
import '../models/stats.dart';
import '../services/scanner_service.dart';

class StatsProvider extends ChangeNotifier {
  CheckinStats? _stats;
  List<ScanHistory> _history = [];
  bool _isLoading = false;
  
  CheckinStats? get stats => _stats;
  List<ScanHistory> get history => _history;
  bool get isLoading => _isLoading;

  Future<void> refreshAll() async {
    _isLoading = true;
    notifyListeners();

    try {
      final futures = await Future.wait([
        ScannerService.getStats(),
        ScannerService.getHistory(limit: 50),
      ]);
      
      _stats = futures[0] as CheckinStats?;
      _history = futures[1] as List<ScanHistory>;
    } catch (e) {
      // Handle error gracefully
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }
}
