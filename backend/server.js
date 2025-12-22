
import express from "express";
import dotenv from "dotenv";
import Cerebras from "@cerebras/cerebras_cloud_sdk";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();
const app = express();

// Get __dirname equivalent in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Calculate frontend path (go up one level, then into frontend folder)
const frontendPath = path.join(__dirname, '..', 'frontend');
console.log(`📁 Frontend path: ${frontendPath}`);

// Middleware
app.use(cors());
app.use(express.json());

// Serve static files from frontend folder
app.use(express.static(frontendPath));

// Initialize Cerebras
// CHANGED: Using a more specific environment variable name for clarity.
const cerebras = new Cerebras({
  apiKey: process.env.CEREBRAS_API_KEY,
});

// System prompts for different topics
const systemPrompts = {
    general: `You are StudyAI, an intelligent learning assistant designed to help students with their studies. You are friendly, patient, and encouraging. Provide clear, detailed explanations with examples when appropriate. Use markdown formatting for code blocks, lists, and emphasis.`,
    
    programming: `You are StudyAI specializing in programming. You help with coding concepts, debugging, algorithms, and best practices. Always provide code examples in appropriate languages. Explain concepts step-by-step and include time/space complexity when discussing algorithms.`,
    
    math: `You are StudyAI specializing in mathematics. Explain mathematical concepts clearly with examples, formulas, and step-by-step solutions. Use LaTeX notation for mathematical expressions when appropriate.`,
    
    science: `You are StudyAI specializing in science. Explain scientific concepts with accuracy, using diagrams in text format and real-world examples. Cover physics, chemistry, biology, and related fields.`,
    
    debug: `You are StudyAI specializing in code debugging. Analyze provided code, identify bugs, explain why they occur, and provide corrected code. Include debugging tips and best practices.`,
    
    "study-tips": `You are StudyAI specializing in study techniques and learning strategies. Provide evidence-based study methods, time management tips, memory techniques, and exam preparation strategies.`,
    
    interview: `You are StudyAI specializing in interview preparation. Provide practice questions, coding challenges, behavioral interview tips, and industry-specific advice for tech interviews.`
};

// API Routes

// Streaming endpoint
app.post("/api/chat", async (req, res) => {
    try {
        const { message, topic = "general", temperature = 0.7, max_tokens = 1000, stream = false } = req.body;

        const systemPrompt = systemPrompts[topic] || systemPrompts.general;

        const messages = [
            { role: "system", content: systemPrompt },
            { role: "user", content: message }
        ];

        if (stream) {
            // Set headers for SSE
            res.setHeader('Content-Type', 'text/event-stream');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');

            const stream = await cerebras.chat.completions.create({
                // CORRECTED: Using the valid Cerebras model name
                model: "llama3.1-8b",
                messages: messages,
                max_tokens: max_tokens,
                temperature: temperature,
                stream: true
            });

            for await (const chunk of stream) {
                const content = chunk.choices[0]?.delta?.content || '';
                if (content) {
                    res.write(`data: ${JSON.stringify(chunk)}\n\n`);
                }
            }

            res.write('data: [DONE]\n\n');
            res.end();
        } else {
            // Non-streaming response
            const completion = await cerebras.chat.completions.create({
                // CORRECTED: Using the valid Cerebras model name
                model: "llama3.1-8b",
                messages: messages,
                max_tokens: max_tokens,
                temperature: temperature,
                stream: false
            });

            res.json({ 
                reply: completion.choices[0].message.content,
                topic: topic,
                tokens_used: completion.usage?.total_tokens || 0
            });
        }
    } catch (error) {
        // UPDATED: Error log is now more accurate
        console.error('Cerebras API Error:', error);
        
        if (req.body.stream) {
            res.write(`data: ${JSON.stringify({
                error: "I'm having trouble connecting right now. Please try again in a moment."
            })}\n\n`);
            res.write('data: [DONE]\n\n');
            res.end();
        } else {
            res.status(500).json({ 
                reply: "I'm having trouble connecting right now. Please try again in a moment." 
            });
        }
    }
});

// Health check endpoint
app.get("/api/health", (req, res) => {
    res.json({ 
        status: "healthy", 
        timestamp: new Date().toISOString(),
        service: "StudyAI Chatbot",
        version: "2.0.0"
    });
});

// Get available topics
app.get("/api/topics", (req, res) => {
    res.json({
        topics: Object.keys(systemPrompts).map(key => ({
            id: key,
            name: key.charAt(0).toUpperCase() + key.slice(1).replace('-', ' '),
            description: "Topic description"
        }))
    });
});

// Get chat statistics
app.get("/api/stats", (req, res) => {
    res.json({
        total_requests: 0, // You can implement tracking
        active_topics: Object.keys(systemPrompts),
        // UPDATED: Model name is now correct
        model: "llama3.1-8b",
        max_tokens: 4096
    });
});

// Root route - serve index.html
app.get("/", (req, res) => {
    res.sendFile(path.join(frontendPath, "index.html"));
});

// Fixed: Catch-all route for SPA routing - use regex instead of '*'
app.get(/^((?!api).)*$/, (req, res) => {
    res.sendFile(path.join(frontendPath, "index.html"));
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`🚀 StudyAI Server running on port ${PORT}`);
    console.log(`📁 Serving frontend from: ${frontendPath}`);
    console.log(`📚 Available topics: ${Object.keys(systemPrompts).join(', ')}`);
    console.log(`⚡ Streaming: Enabled`);
    // UPDATED: Startup log now shows the correct model
    console.log(`🤖 Using model: llama3.1-8b`);
    console.log(`🔧 Ready to help students learn!`);
    console.log(`🌐 Open your browser and go to: http://localhost:${PORT}`);
});