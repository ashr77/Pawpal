const express = require('express');
const articleController = require('../controllers/article.controller');

// Public Knowledge Hub (FR-17): published articles only.
const articles = express.Router();
articles.get('/', articleController.listPublished);
articles.get('/:id', articleController.getPublished);

const categories = express.Router();
categories.get('/', articleController.listCategories);

module.exports = { articles, categories };
