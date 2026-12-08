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

class ChatMessage {
  final String? id;
  final String? sender;
  final String? message;
  final String? receiver;
  final String? type;
  final String? statusRead;
  final String? statusConnect;
  final String? idCard;
  final String? statusEnd;
  final String? role;
  final String? createdAt;
  final List<String>? image;

  ChatMessage({
    this.id,
    this.sender,
    this.message,
    this.receiver,
    this.type,
    this.statusRead,
    this.statusConnect,
    this.idCard,
    this.statusEnd,
    this.role,
    this.createdAt,
    this.image,
  });

  factory ChatMessage.fromJson(Map<String, dynamic> json) {
    return ChatMessage(
      id: json['_id'],
      sender: json['sender'],
      message: json['message'],
      receiver: json['reciever'], // Note: Correct key typo if needed
      type: json['type'],
      statusRead: json['status_read'],
      statusConnect: json['status_connect'],
      idCard: json['id_card'],
      statusEnd: json['status_end'],
      role: json['role'],
      createdAt: json['createdAt'],
      image: json['image'] != null ? List<String>.from(json['image']) : [],
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '_id': id,
      'sender': sender,
      'message': message,
      'reciever': receiver,
      'type': type,
      'status_read': statusRead,
      'status_connect': statusConnect,
      'id_card': idCard,
      'status_end': statusEnd,
      'role': role,
      'createdAt': createdAt,
      'image': image,
    };
  }
}
