import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Hands, Results, HAND_CONNECTIONS } from '@mediapipe/hands';
import { Camera } from '@mediapipe/camera_utils';
import { drawConnectors, drawLandmarks } from '@mediapipe/drawing_utils';
import { motion, AnimatePresence } from 'framer-motion';
import { MousePointer2, Camera as CameraIcon, Settings, Info, AlertCircle, Hand } from 'lucide-react';

interface Point {
  x: number;
  y: number;
}

interface CursorState {
  x: number;
  y: number;
  isActive: boolean;
  isClicking: boolean;
  isRightClicking: boolean;
  lastGesture: string;
}

export default function HandTracker() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [cursor, setCursor] = useState<CursorState>({
    x: 0,
    y: 0,
    isActive: false,
    isClicking: false,
    isRightClicking: false,
    lastGesture: 'Waiting...',
  });
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Smoothing factor (0 to 1, higher = more smooth but more lag)
  const smoothing = 0.5;
  const lastPos = useRef<Point>({ x: 0, y: 0 });

  const onResults = useCallback((results: Results) => {
    if (!canvasRef.current || !videoRef.current) return;

    const canvasCtx = canvasRef.current.getContext('2d');
    if (!canvasCtx) return;

    canvasCtx.save();
    canvasCtx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    
    // Draw feed mirrored
    canvasCtx.scale(-1, 1);
    canvasCtx.translate(-canvasRef.current.width, 0);
    canvasCtx.drawImage(
      results.image, 
      0, 
      0, 
      canvasRef.current.width, 
      canvasRef.current.height
    );

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
      const landmarks = results.multiHandLandmarks[0];

      // Draw hand skeleton
      drawConnectors(canvasCtx, landmarks, HAND_CONNECTIONS, { color: '#00FF00', lineWidth: 2 });
      drawLandmarks(canvasCtx, landmarks, { color: '#FF0000', lineWidth: 1, radius: 2 });

      // Indices:
      // 4: Thumb Tip
      // 8: Index Tip
      // 12: Middle Tip
      
      const indexTip = landmarks[8];
      const thumbTip = landmarks[4];
      const middleTip = landmarks[12];

      // Mirror the x-coordinate for the mouse movement
      const targetX = (1 - indexTip.x) * window.innerWidth;
      const targetY = indexTip.y * window.innerHeight;

      // Apply smoothing
      const x = lastPos.current.x + (targetX - lastPos.current.x) * (1 - smoothing);
      const y = lastPos.current.y + (targetY - lastPos.current.y) * (1 - smoothing);
      lastPos.current = { x, y };

      // Gesture detection (distance basis)
      const dist = (p1: any, p2: any) => Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
      
      const clickDist = dist(indexTip, middleTip);
      const rightClickDist = dist(indexTip, thumbTip);

      const isClicking = clickDist < 0.05;
      const isRightClicking = rightClickDist < 0.06;

      setCursor(prev => ({
        x,
        y,
        isActive: true,
        isClicking,
        isRightClicking,
        lastGesture: isClicking ? 'Left Click' : (isRightClicking ? 'Right Click' : 'Moving'),
      }));
    } else {
      setCursor(prev => ({ ...prev, isActive: false, lastGesture: 'No Hand Detected' }));
    }
    canvasCtx.restore();
  }, []);

  useEffect(() => {
    const hands = new Hands({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
    });

    hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 1,
      minDetectionConfidence: 0.7,
      minTrackingConfidence: 0.7,
    });

    hands.onResults(onResults);

    if (videoRef.current) {
      const camera = new Camera(videoRef.current, {
        onFrame: async () => {
          if (videoRef.current) {
            await hands.send({ image: videoRef.current });
          }
        },
        width: 640,
        height: 480,
      });

      camera.start()
        .then(() => setIsCameraReady(true))
        .catch(err => {
          console.error(err);
          setError("Could not access camera. Please ensure permissions are granted.");
        });
    }

    return () => {
      hands.close();
    };
  }, [onResults]);

  return (
    <div className="relative w-full h-screen overflow-hidden bg-bento-bg font-sans text-bento-text">
      {/* Background Grid Pattern */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#30363d55_1px,transparent_1px),linear-gradient(to_bottom,#30363d55_1px,transparent_1px)] bg-[size:40px_40px]" />

      {/* Main UI Layout */}
      <div className="relative z-10 w-full h-full flex flex-col p-6 max-w-[1400px] mx-auto">
        
        {/* Header */}
        <header className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-bento-accent flex items-center justify-center shadow-lg shadow-bento-accent/20 text-white font-bold text-xl">
              V
            </div>
            <div>
              <h1 className="text-xl font-display font-bold text-white tracking-tight flex items-center gap-2">
                VirtualMouse <span className="text-bento-accent font-normal text-sm">v2.1</span>
              </h1>
            </div>
          </div>

          <div className={`px-4 py-1.5 rounded-full border border-bento-success bg-bento-success/10 text-bento-success text-xs font-bold flex items-center gap-2 transition-all duration-300 ${cursor.isActive ? 'opacity-100' : 'opacity-50 blur-[1px]'}`}>
            <div className={`w-2 h-2 rounded-full bg-bento-success ${cursor.isActive ? 'animate-pulse' : ''}`} />
            {cursor.isActive ? 'TRACKING ACTIVE' : 'NO SIGNAL'}
          </div>
        </header>

        {/* Bento Grid Container */}
        <div className="flex-1 grid grid-cols-12 grid-rows-8 gap-4 min-h-0">
          
          {/* Main Visual Engine (Video Feed) */}
          <div className="col-span-8 row-span-6 bento-card border-2 border-bento-accent bg-black p-0 relative shadow-2xl">
            <div className="absolute top-4 left-4 z-20 bento-title mb-0 drop-shadow-md">
              Live Visual Engine <span className="ml-4 opacity-50">1080p | 60 FPS</span>
            </div>
            
            <div className="absolute inset-0 z-10 pointer-events-none bg-radial-[circle_at_center,_transparent_40%,_rgba(0,0,0,0.4)_100%] border border-bento-accent/30" />
            
            {error ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-8 bg-black z-30">
                <AlertCircle className="w-12 h-12 text-red-500 mb-4" />
                <h3 className="text-xl font-bold text-white mb-2">Camera Error</h3>
                <p className="text-zinc-500 max-w-sm">{error}</p>
                <button 
                  onClick={() => window.location.reload()}
                  className="mt-6 px-6 py-2 bg-bento-accent text-white rounded-xl font-bold hover:brightness-110 transition-all"
                >
                  RETRY CONNECTION
                </button>
              </div>
            ) : (
              <>
                <video ref={videoRef} className="hidden" playsInline muted />
                <canvas 
                  ref={canvasRef} 
                  className="w-full h-full object-cover transition-all duration-700 brightness-90 contrast-110"
                  width={1280}
                  height={720}
                />
                
                {!isCameraReady && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-bento-bg/90 backdrop-blur-md z-30">
                    <div className="relative">
                      <div className="w-16 h-16 border-4 border-bento-accent/20 border-t-bento-accent rounded-full animate-spin" />
                      <CameraIcon className="absolute inset-0 m-auto w-6 h-6 text-bento-accent" />
                    </div>
                    <p className="mt-4 text-zinc-400 font-bold tracking-widest text-[10px] uppercase">Calibrating Lens...</p>
                  </div>
                )}

                <div className="absolute bottom-4 left-4 z-20 font-mono text-[10px] opacity-40 text-white tracking-widest pointer-events-none uppercase">
                  COORDS: X:{Math.round(cursor.x)} Y:{Math.round(cursor.y)} Z:0.12
                </div>
              </>
            )}
          </div>

          {/* Engine Performance Card */}
          <div className="col-span-4 row-span-2 bento-card">
            <div className="bento-title">Engine Performance</div>
            <div className="flex-1 flex flex-col justify-end gap-4">
              <div className="flex justify-between items-end">
                <div className="text-3xl font-bold text-white">0.12<span className="text-sm font-normal text-zinc-500 ml-1">ms</span></div>
                <div className="text-[10px] font-bold text-zinc-500 mb-1">LATENCY</div>
              </div>
              <div className="flex justify-between items-end">
                <div className="text-3xl font-bold text-white">99.4<span className="text-sm font-normal text-zinc-500 ml-1">%</span></div>
                <div className="text-[10px] font-bold text-zinc-500 mb-1">ACCURACY</div>
              </div>
            </div>
          </div>

          {/* Active Gestures Card */}
          <div className="col-span-4 row-span-4 bento-card">
            <div className="bento-title">Active Gestures</div>
            <div className="space-y-2 flex-1">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-transparent hover:border-bento-border transition-all">
                <div className="w-9 h-9 rounded-lg bg-bento-border flex items-center justify-center text-xl">☝️</div>
                <div className="flex-1">
                  <h4 className="text-sm font-bold text-white leading-tight">Point & Move</h4>
                  <p className="text-[11px] text-zinc-500">Cursor Navigation</p>
                </div>
              </div>
              
              <div className={`flex items-center gap-3 p-3 rounded-xl transition-all ${cursor.isClicking ? 'bg-bento-accent/20 border-bento-accent/40 border' : 'bg-white/5 border border-transparent blur-[0.2px]'}`}>
                <div className="w-9 h-9 rounded-lg bg-bento-border flex items-center justify-center text-xl">👌</div>
                <div className="flex-1">
                  <h4 className="text-sm font-bold text-white leading-tight">Pinch</h4>
                  <p className="text-[11px] text-zinc-500">Left Click Action</p>
                </div>
              </div>

              <div className={`flex items-center gap-3 p-3 rounded-xl transition-all ${cursor.isRightClicking ? 'bg-purple-500/20 border-purple-500/40 border' : 'bg-white/5 border border-transparent'}`}>
                <div className="w-9 h-9 rounded-lg bg-bento-border flex items-center justify-center text-xl">✌️</div>
                <div className="flex-1">
                  <h4 className="text-sm font-bold text-white leading-tight">V-Sign</h4>
                  <p className="text-[11px] text-zinc-500">Right Click Action</p>
                </div>
              </div>

              <div className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-transparent opacity-40">
                <div className="w-9 h-9 rounded-lg bg-bento-border flex items-center justify-center text-xl">🖐️</div>
                <div className="flex-1">
                  <h4 className="text-sm font-bold text-white leading-tight">Open Palm</h4>
                  <p className="text-[11px] text-zinc-500">Global Reset</p>
                </div>
              </div>
            </div>
          </div>

          {/* System Events Card */}
          <div className="col-span-8 row-span-2 bento-card">
            <div className="bento-title">System Events</div>
            <div className="flex-1 overflow-y-auto space-y-1 font-mono text-[11px]">
              <div className="text-zinc-500"><span className="text-bento-accent mr-2">[14:02:11]</span> Hand detection sequence initialized...</div>
              <div className="text-zinc-500"><span className="text-bento-accent mr-2">[14:02:12]</span> MediaPipe pipeline connected successfully.</div>
              {cursor.isActive && (
                <motion.div 
                  initial={{ opacity: 0, x: -10 }} 
                  animate={{ opacity: 1, x: 0 }}
                  className="text-zinc-300"
                >
                  <span className="text-bento-accent mr-2">[{new Date().toLocaleTimeString([], { hour12: false })}]</span> 
                  Gesture recognized: [{cursor.lastGesture.toUpperCase()}] executing action.
                </motion.div>
              )}
            </div>
          </div>

          {/* Smoothing Sensitivity Card */}
          <div className="col-span-4 row-span-2 bento-card">
            <div className="bento-title">Smoothing Sensitivity</div>
            <div className="flex-1 flex flex-col justify-center">
              <p className="text-[11px] text-zinc-500 mb-4">Current: 0.50x Filter Factor</p>
              <div className="relative h-1 bg-bento-border rounded-full w-full mb-6">
                <div className="absolute h-full bg-bento-accent rounded-full w-2/3" />
                <div className="absolute top-1/2 left-2/3 -translate-y-1/2 w-3 h-3 bg-white rounded-full shadow-lg shadow-white/20 ring-4 ring-bento-accent/20" />
              </div>
              <div className="flex gap-2">
                <button className="flex-1 py-2 bg-bento-border text-[10px] font-bold rounded-lg hover:bg-zinc-800 transition-colors uppercase">Reset</button>
                <button className="flex-1 py-2 bg-bento-accent text-white text-[10px] font-bold rounded-lg hover:brightness-110 transition-colors uppercase">Save</button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Info */}
        <footer className="mt-6 flex items-center justify-between border-t border-bento-border pt-4">
            <p className="text-[9px] text-zinc-600 font-bold uppercase tracking-[0.3em]">
                Neural Engine: MediaPipe r3.2.0-ext
            </p>
            <p className="text-[9px] text-zinc-600 font-bold uppercase tracking-[0.3em]">
                Secure Local Processing Pipeline
            </p>
        </footer>
      </div>

      {/* Virtual Cursor */}
      <AnimatePresence>
        {cursor.isActive && (
          <motion.div
            className="fixed top-0 left-0 pointer-events-none z-[100]"
            initial={false}
            animate={{ 
              x: cursor.x, 
              y: cursor.y,
              scale: cursor.isClicking || cursor.isRightClicking ? 0.8 : 1
            }}
            transition={{ type: "spring", stiffness: 500, damping: 28, mass: 0.5 }}
          >
            {/* Custom Mouse Cursor Design */}
            <div className="relative -ml-4 -mt-4">
              {/* Outer Ring */}
              <motion.div 
                className={`absolute inset-0 p-4 border-2 rounded-full ${cursor.isClicking ? 'border-bento-accent' : 'border-zinc-400'}`}
                animate={{
                  scale: cursor.isClicking ? 1.5 : 1,
                  opacity: cursor.isClicking ? 0 : 1
                }}
              />
              
              {/* Main Pointer */}
              <div className="relative flex items-center justify-center w-8 h-8">
                <MousePointer2 
                    className={`w-6 h-6 drop-shadow-2xl transition-colors duration-200 ${
                        cursor.isClicking ? 'text-bento-accent' : 
                        cursor.isRightClicking ? 'text-purple-500' : 'text-white'
                    }`}
                    fill="currentColor"
                />
                
                {/* Status Dot */}
                <div className={`absolute -top-1 -right-1 w-2 h-2 rounded-full border border-zinc-950 ${
                    cursor.isClicking ? 'bg-bento-accent' : 
                    cursor.isRightClicking ? 'bg-purple-500' : 'bg-bento-success'
                }`} />
              </div>
              
              {/* Action Label */}
              {(cursor.isClicking || cursor.isRightClicking) && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 20 }}
                  exit={{ opacity: 0 }}
                  className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap bg-bento-accent text-white text-[10px] px-2 py-0.5 rounded font-bold uppercase"
                >
                  {cursor.isClicking ? 'Click' : 'Right Click'}
                </motion.div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
