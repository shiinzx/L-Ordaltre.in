import '../config/api_config.dart';
import '../models/checkin_result.dart';
import '../models/scan_history.dart';
import '../models/stats.dart';
import 'api_service.dart';

class ScannerService {
  /// Check-in ticket with QR hash
  static Future<CheckinResult> checkinTicket(
    String qrHash,
    String staffId,
  ) async {
    final response = await ApiService.post(
      ApiConfig.staffCheckin,
      {
        'qr_code_hash': qrHash.trim(),
        'staff_id': staffId,
        'mode': 'ONLINE',
      },
    );

    return CheckinResult.fromJson(response);
  }

  /// Get scan history for staff
  static Future<List<ScanHistory>> getHistory({
    int limit = 50,
    int offset = 0,
  }) async {
    final response = await ApiService.get(
      ApiConfig.staffCheckins,
      queryParams: {
        'limit': limit.toString(),
        'offset': offset.toString(),
      },
    );

    if (response['success'] == true) {
      final List data = response['data'] ?? [];
      return data.map((e) => ScanHistory.fromJson(e)).toList();
    }
    return [];
  }

  /// Get check-in statistics
  static Future<CheckinStats?> getStats() async {
    final response = await ApiService.get(ApiConfig.staffStats);

    if (response['success'] == true) {
      return CheckinStats.fromJson(response['data']);
    }
    return null;
  }
}
