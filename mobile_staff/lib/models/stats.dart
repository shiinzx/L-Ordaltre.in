class CheckinStats {
  final int totalTickets;
  final int checkedIn;
  final int remaining;
  final int rejected;
  final int myCheckins;
  final String? gate;
  final String? assignedEventId;

  CheckinStats({
    required this.totalTickets,
    required this.checkedIn,
    required this.remaining,
    required this.rejected,
    required this.myCheckins,
    this.gate,
    this.assignedEventId,
  });

  factory CheckinStats.fromJson(Map<String, dynamic> json) {
    return CheckinStats(
      totalTickets: json['total_tickets'] ?? 0,
      checkedIn: json['checked_in'] ?? 0,
      remaining: json['remaining'] ?? 0,
      rejected: json['rejected'] ?? 0,
      myCheckins: json['my_checkins'] ?? 0,
      gate: json['gate'],
      assignedEventId: json['assigned_event_id'],
    );
  }

  double get checkedInPercentage =>
      totalTickets > 0 ? (checkedIn / totalTickets) * 100 : 0;
}
