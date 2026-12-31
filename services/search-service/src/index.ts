import express from "express";
import dotenv from "dotenv";
import { z } from "zod";
import mysql, { RowDataPacket } from "mysql2/promise";

// load .env file
dotenv.config();
const PORT = process.env.PORT || 3000;
const DB_CONN = process.env.DB_CONN;

if (!DB_CONN) {
  console.error("DB_CONN isn't set and is required");
  process.exit(1);
}

// create database connection pool
const pool = mysql.createPool(DB_CONN);

export default pool;

const app = express();
app.use(express.json());

interface Buy extends RowDataPacket {
  itemId: number;
  itemName: string;
  category: string;
  price: string; // because mysql decimal type returns a string
  location: string;
  status: string;
  description: string;
}

const searchParamsSchema = z.object({
  category: z.string("category is required").nonempty("category is required"),
});

app.get("/search", async (req, res) => {
  // validate search params
  const result = searchParamsSchema.safeParse(req.query);
  if (!result.success) {
    // todo: refine error
    return res.status(400).json({
      error: "invalid arguments",
      details: result.error.issues.map(
        (issue) => `${issue.path.join(".")}: ${issue.message}`
      ),
    });
  }

  const { category } = result.data;

  console.log(
    `The Main app request search for items where category=${category}`
  );
  try {
    const [rows] = await pool.query<Buy[]>(
      "SELECT * FROM Buy WHERE category = ?",
      [category]
    );
    const formatted = rows.map((row) => ({
      ...row,
      price: parseFloat(row.price),
    }));
    console.log(
      `Microservice-A reply to Main app search for items where category=${category}:`,
      formatted
    );
    res.json(formatted);
  } catch (err) {
    console.error("error querying items: ", err);
    res.status(500).json({ error: "unexpected error" });
  }
});

app.listen(PORT, () => {
  console.log(`search service running on http://localhost:${PORT}`);
});
