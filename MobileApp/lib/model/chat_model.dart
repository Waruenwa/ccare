class ChatModel {
  final int? page;
  final int? limit;
  final int? totalMessages;
  final int? totalPages;
  final List<ChatMessage>? messages;

  ChatModel({
    this.page,
    this.limit,
    this.totalMessages,
    this.totalPages,
    this.messages,
  });

  // Parsing the 'messages' list properly
  factory ChatModel.fromJson(Map<String, dynamic> json) {
    return ChatModel(
      page: json['page'],
      limit: json['limit'],
      totalMessages: json['totalMessages'],
      totalPages: json['totalPages'],
      messages: (json['messages'] as List<dynamic>?)
          ?.map((item) => ChatMessage.fromJson(item as Map<String, dynamic>))
          .toList(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'page': page,
      'limit': limit,
      'totalMessages': totalMessages,
      'totalPages': totalPages,
      'messages': messages?.map((msg) => msg.toJson()).toList(),
    };
  }
}

class StatusSendAdminModel {
  final int? status;
  final int? totalSA;
  final List<ChatMessage>? results;

  StatusSendAdminModel({
    this.status,
    this.totalSA,
    this.results,
  });

  // Parsing the 'messages' list properly
  factory StatusSendAdminModel.fromJson(Map<String, dynamic> json) {
    return StatusSendAdminModel(
      status: json['status'],
      totalSA: json['totalSA'],
      results: (json['results'] as List<dynamic>?)
          ?.map((item) => ChatMessage.fromJson(item as Map<String, dynamic>))
          .toList(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'status': status,
      'totalSA': totalSA,
      'results': results?.map((msg) => msg.toJson()).toList(),
    };
  }
}

class ChatMessage {
  final String? conversationId;
  final String? id;
  final String? clientMessageId;
  final String? sender;
  final String? message;
  final String? receiver;
  final String? type;
  final String? statusRead;
  final String? statusConnect;
  final String? idCard;
  final String? statusEnd;
  final String? role;
  final String? nameAdmin;
  final String? createdAt;
  final List<String>? image;

  ChatMessage({
    this.conversationId,
    this.id,
    this.clientMessageId,
    this.sender,
    this.message,
    this.receiver,
    this.type,
    this.statusRead,
    this.statusConnect,
    this.idCard,
    this.statusEnd,
    this.role,
    this.nameAdmin,
    this.createdAt,
    this.image,
  });

  factory ChatMessage.fromJson(Map<String, dynamic> json) {
    return ChatMessage(
      conversationId: json['conversationId'],
      id: json['_id'],
      clientMessageId: json['clientMessageId'],
      sender: json['sender'],
      message: json['message'],
      receiver: json['reciever'], // Note: Correct key typo if needed
      type: json['type'],
      statusRead: json['status_read'],
      statusConnect: json['status_connect'],
      idCard: json['id_card'],
      statusEnd: json['status_end'],
      role: json['role'],
      nameAdmin: json['nameadmin'],
      createdAt: json['createdAt'],
      image: json['image'] != null ? List<String>.from(json['image']) : [],
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '_id': id,
      'conversationId': conversationId,
      'clientMessageId': clientMessageId,
      'sender': sender,
      'message': message,
      'reciever': receiver,
      'type': type,
      'status_read': statusRead,
      'status_connect': statusConnect,
      'id_card': idCard,
      'status_end': statusEnd,
      'role': role,
      'nameadmin': nameAdmin,
      'createdAt': createdAt,
      'image': image,
    };
  }

  // Method to update statusRead and return a new ChatMessage instance
  ChatMessage copyWith({
    String? id,
    String? clientMessageId,
    String? sender,
    String? message,
    String? receiver,
    String? type,
    String? statusRead,
    String? statusConnect,
    String? idCard,
    String? statusEnd,
    String? role,
    String? createdAt,
    List<String>? image,
  }) {
    return ChatMessage(
      conversationId: conversationId,
      id: id ?? this.id,
      clientMessageId: clientMessageId ?? this.clientMessageId,
      sender: sender ?? this.sender,
      message: message ?? this.message,
      receiver: receiver ?? this.receiver,
      type: type ?? this.type,
      statusRead: statusRead ?? this.statusRead,
      statusConnect: statusConnect ?? this.statusConnect,
      idCard: idCard ?? this.idCard,
      statusEnd: statusEnd ?? this.statusEnd,
      role: role ?? this.role,
      nameAdmin: nameAdmin,
      createdAt: createdAt ?? this.createdAt,
      image: image ?? this.image,
    );
  }
}
