@echo off
echo 🚀 Installing TikTok Tool Website Dependencies...

REM Install Node.js dependencies
echo 📦 Installing npm packages...
call npm install

REM Create .env.local if not exists
if not exist .env.local (
    echo 📝 Creating .env.local file...
    copy .env.example .env.local
    echo ⚠️  Please update .env.local with your MongoDB URI and JWT_SECRET
)

echo ✅ Installation completed!
echo.
echo 🔧 Next steps:
echo 1. Update .env.local with your configuration
echo 2. Start MongoDB server
echo 3. Run 'npm run dev' to start the development server
echo 4. Visit http://localhost:3000
pause
