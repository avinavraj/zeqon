import app from './zeqonApp';

const PORT = Number(process.env.PORT) || 4000;

app.listen(PORT, () => {
  console.log(`Zeqon API listening on http://localhost:${PORT}`);
});
