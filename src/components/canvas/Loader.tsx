/*
 * From Uiverse.io by andrew-demchenk0 - https://uiverse.io/andrew-demchenk0/kind-ladybug-7
 * MIT License, Copyright (c) andrew-demchenk0 (A)
 */
import React from 'react';

const Loader = () => {
  return (
    <>
      <div className="uiverse-pacman-loader-wrapper" aria-label="Loading">
        <div className="uiverse-pacman" />
        <div className="uiverse-pacman-dots">
          <div className="uiverse-pacman-dot" />
          <div className="uiverse-pacman-dot" />
          <div className="uiverse-pacman-dot" />
          <div className="uiverse-pacman-dot" />
        </div>
      </div>
      <style>{`
        .uiverse-pacman-loader-wrapper {
          position: relative;
          width: 110px;
          height: 66px;
          top: 0;
          left: 0;
          bottom: 0;
          right: 0;
          margin: auto;
          isolation: isolate;
        }

        .uiverse-pacman-loader-wrapper .uiverse-pacman::before {
          content: '';
          position: absolute;
          top: 25px;
          left: 25px;
          width: 50px;
          height: 25px;
          background-color: #EFF107;
          border-radius: 100px 100px 0 0;
          transform: translate(-50%, -50%);
          animation: uiverse-pac-top 0.5s linear infinite;
          transform-origin: center bottom;
        }

        .uiverse-pacman-loader-wrapper .uiverse-pacman::after {
          content: '';
          position: absolute;
          top: 25px;
          left: 25px;
          width: 50px;
          height: 25px;
          background-color: #EFF107;
          border-radius: 0 0 100px 100px;
          transform: translate(-50%, 50%);
          animation: uiverse-pac-bot 0.5s linear infinite;
          transform-origin: center top;
        }

        @keyframes uiverse-pac-top {
          0% {
            transform: translate(-50%, -50%) rotate(0);
          }
          50% {
            transform: translate(-50%, -50%) rotate(-30deg);
          }
          100% {
            transform: translate(-50%, -50%) rotate(0);
          }
        }

        @keyframes uiverse-pac-bot {
          0% {
            transform: translate(-50%, 50%) rotate(0);
          }
          50% {
            transform: translate(-50%, 50%) rotate(30deg);
          }
          100% {
            transform: translate(-50%, 50%) rotate(0);
          }
        }

        .uiverse-pacman-loader-wrapper .uiverse-pacman-dots .uiverse-pacman-dot {
          position: absolute;
          z-index: -1;
          top: 32.5px;
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: #fff;
        }

        .uiverse-pacman-loader-wrapper .uiverse-pacman-dots .uiverse-pacman-dot:nth-child(1) {
          left: 90px;
          animation: uiverse-dot-stage1 0.5s infinite;
        }

        .uiverse-pacman-loader-wrapper .uiverse-pacman-dots .uiverse-pacman-dot:nth-child(2) {
          left: 60px;
          animation: uiverse-dot-stage1 0.5s infinite;
        }

        .uiverse-pacman-loader-wrapper .uiverse-pacman-dots .uiverse-pacman-dot:nth-child(3) {
          left: 30px;
          animation: uiverse-dot-stage1 0.5s infinite;
        }

        .uiverse-pacman-loader-wrapper .uiverse-pacman-dots .uiverse-pacman-dot:nth-child(4) {
          left: 10px;
          animation: uiverse-dot-stage2 0.5s infinite;
        }

        @keyframes uiverse-dot-stage1 {
          0% {
            transform: translate(0, 0);
          }
          100% {
            transform: translate(-24px, 0);
          }
        }

        @keyframes uiverse-dot-stage2 {
          0% {
            transform: scale(1);
          }
          5%, 100% {
            transform: scale(0);
          }
        }
      `}</style>
    </>
  );
};

export default Loader;
