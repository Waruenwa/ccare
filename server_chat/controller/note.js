const Modelchatnote = require('../model/note');

module.exports.CreateNote = async (req, res) => {
  try {
    let datanote = req.body;
    const result = await Modelchatnote.create(datanote);
    return res.json({ status: true, data: result });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server Error' });
  }
};

module.exports.GetNoteID = async (req, res) => {
  try {
    // const id_card = req.params.id_card;
    const { id_card } = req.query;
    const getdata = await Modelchatnote.findOne({ id_card: id_card }).exec();
    return res.json({ status: true, data: getdata });
  } catch (error) {
    console.log(error);
    res.status(500).send('Server Error');
  }
};

module.exports.UpdateNote = async (req, res) => {
  try {
    // code
    const { id_card } = req.query;
    const updated = await Modelchatnote.findOneAndUpdate(
      { id_card: id_card },
      req.body,
      {
        new: true,
      }
    ).exec();
    return res.json({ status: true, data: updated });
  } catch (err) {
    // error
    console.log(err);
    res.status(500).send('Server Error');
  }
};
