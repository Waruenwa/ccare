const mongoose = require('mongoose');

const CreateNoteSchema = mongoose.Schema(
  {
    name: String,
    id_card: String,
    textnote: String,
  },
  { timestamps: true }
);

module.exports = mongoose.model('create_note', CreateNoteSchema);
