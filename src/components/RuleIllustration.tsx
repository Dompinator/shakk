import React, { useState } from 'react';
import bishopHorseImg from '../assets/images/rule_bishop_horse_1796404834213.jpg';
import enPassantImg from '../assets/images/rule_en_passant_1796404836138.jpg';
import imRookifiedImg from '../assets/images/rule_im_rookified_1796405576033.jpg';
import noQueenImg from '../assets/images/rule_no_queen_1796405577819.jpg';
import oppositeCastleImg from '../assets/images/rule_opposite_castle_1796404836450.jpg';
import pawnStopImg from '../assets/images/rule_pawn_stop_1796405577326.jpg';
import quadrupleRooksImg from '../assets/images/rule_quadruple_rooks_1796405578117.jpg';
import reverseCheckmateImg from '../assets/images/rule_reverse_checkmate_1796404835068.jpg';
import rookBishopImg from '../assets/images/rule_rook_bishop_1796404833693.jpg';
import shortKnightImg from '../assets/images/rule_short_knight_1796404835477.jpg';
import undoPawnImg from '../assets/images/rule_undo_pawn_1796405576632.jpg';

const PHOTO_MAP: Record<string, { src: string; alt: string }> = {
  R001: {
    src: shortKnightImg,
    alt: 'Hand-drawn ink sketch of a knight falling one square short',
  },
  R002: {
    src: bishopHorseImg,
    alt: 'Hand-drawn ink sketch of a bishop and horse swapping moves',
  },
  R003: {
    src: enPassantImg,
    alt: 'Hand-drawn ink sketch of a pawn leaping sideways past another pawn',
  },
  R004: {
    src: rookBishopImg,
    alt: 'Hand-drawn ink sketch of a rook sliding diagonally wearing a mitre',
  },
  R008: {
    src: oppositeCastleImg,
    alt: 'Hand-drawn ink sketch of a king sneaking into an enemy rook tower',
  },
  R010: {
    src: reverseCheckmateImg,
    alt: 'Hand-drawn ink sketch of a checkmated king receiving a crown',
  },
  R011: {
    src: undoPawnImg,
    alt: 'Hand-drawn ink sketch of a pawn stepping backwards',
  },
  R012: {
    src: imRookifiedImg,
    alt: 'Hand-drawn ink sketch of a queen transforming into a rook tower',
  },
  R013: {
    src: pawnStopImg,
    alt: 'Hand-drawn ink sketch of two facing pawns dissolving into ink dust',
  },
  R014: {
    src: noQueenImg,
    alt: 'Hand-drawn ink sketch of an empty dotted outline where the queen vanished',
  },
  R015: {
    src: quadrupleRooksImg,
    alt: 'Hand-drawn ink sketch of four rook towers arrayed along the ranks',
  },
};

const HandDrawnSvgFallback: React.FC<{ ruleId: string }> = ({ ruleId }) => {
  return (
    <svg
      viewBox="0 0 400 300"
      className="w-full h-full bg-[#EFE3C8]"
      aria-label={`Hand-drawn rule illustration for ${ruleId}`}
    >
      {/* Parchment frame */}
      <rect x="10" y="10" width="380" height="280" rx="4" fill="#F3E8CE" stroke="#3D2E1E" strokeWidth="2.5" />
      <rect x="18" y="18" width="364" height="264" rx="2" fill="none" stroke="#6B533B" strokeWidth="1" strokeDasharray="4 3" />

      {ruleId === 'R005' && (
        <g stroke="#2B1F14" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* Top row (Pawns moved to back rank) */}
          <rect x="70" y="55" width="260" height="44" fill="#E3D2B0" strokeWidth="2" />
          {[100, 155, 210, 265].map((cx) => (
            <g key={cx} transform={`translate(${cx}, 77)`}>
              <circle cx="0" cy="-8" r="7" fill="#3D2E1E" />
              <path d="M -9,14 L 9,14 L 5,-1 L -5,-1 Z" fill="#3D2E1E" />
            </g>
          ))}
          {/* Swap arrows */}
          <path d="M 110,115 C 85,145 85,160 110,185" strokeWidth="2.5" />
          <path d="M 103,180 L 112,187 L 114,175" strokeWidth="2.5" />
          <path d="M 290,185 C 315,155 315,140 290,115" strokeWidth="2.5" />
          <path d="M 286,125 L 288,113 L 298,120" strokeWidth="2.5" />
          {/* Bottom row (King & Rooks moved forward) */}
          <rect x="70" y="198" width="260" height="44" fill="#D5C097" strokeWidth="2" />
          <g transform="translate(200, 222)">
            <path d="M -12,14 L 12,14 L 10,-6 L -10,-6 Z" fill="#F8F1E1" strokeWidth="2" />
            <path d="M 0,-18 L 0,-7 M -5,-13 L 5,-13" strokeWidth="2.5" />
          </g>
          <g transform="translate(130, 222)">
            <path d="M -9,14 L 9,14 L 8,-8 L -8,-8 Z" fill="#F8F1E1" strokeWidth="2" />
          </g>
          <g transform="translate(270, 222)">
            <path d="M -9,14 L 9,14 L 8,-8 L -8,-8 Z" fill="#F8F1E1" strokeWidth="2" />
          </g>
        </g>
      )}

      {ruleId === 'R006' && (
        <g stroke="#2B1F14" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* Two rows of marching pawns */}
          <rect x="55" y="75" width="290" height="150" fill="#E6D7B8" strokeWidth="2" />
          {[0, 1, 2, 3, 4].map((col) =>
            [125, 190].map((cy) => (
              <g key={`${col}-${cy}`} transform={`translate(${92 + col * 54}, ${cy})`}>
                <circle cx="0" cy="-12" r="8" fill={cy === 125 ? '#F8F1E1' : '#3D2E1E'} strokeWidth="2" />
                <path
                  d="M -10,16 L 10,16 L 6,-4 L -6,-4 Z"
                  fill={cy === 125 ? '#F8F1E1' : '#3D2E1E'}
                  strokeWidth="2"
                />
              </g>
            ))
          )}
          <path d="M 48,150 L 352,150" stroke="#6B533B" strokeWidth="1.5" strokeDasharray="5 4" />
        </g>
      )}

      {ruleId === 'R007' && (
        <g stroke="#2B1F14" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* Chessboard base */}
          <path d="M 70,225 L 330,225 L 305,255 L 95,255 Z" fill="#D5C097" strokeWidth="2" />
          {/* Queen Horse hybrid silhouette */}
          <path
            d="M 160,225 C 160,180 185,155 170,125 C 155,118 145,130 135,120 C 128,110 148,88 166,78 L 160,55 L 182,66 L 198,48 L 210,68 L 232,56 L 222,82 C 245,98 258,132 252,175 C 248,198 252,212 260,225 Z"
            fill="#F8F1E1"
            strokeWidth="2.4"
          />
          {/* Crown jewels */}
          <circle cx="160" cy="52" r="4" fill="#3D2E1E" />
          <circle cx="198" cy="45" r="4.5" fill="#3D2E1E" />
          <circle cx="234" cy="53" r="4" fill="#3D2E1E" />
          {/* Eye & mane sketch lines */}
          <circle cx="168" cy="95" r="3" fill="#2B1F14" />
          <path d="M 228,96 C 242,108 248,125 245,142" strokeWidth="1.8" />
          {/* L-jump motion arc */}
          <path d="M 92,185 Q 92,95 145,95" strokeWidth="2" strokeDasharray="5 4" />
          <circle cx="92" cy="190" r="5" fill="#3D2E1E" />
        </g>
      )}

      {ruleId === 'R009' && (
        <g stroke="#2B1F14" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* Radiant 8-way queen movement lines */}
          <g stroke="#8A6D4E" strokeWidth="1.6" strokeDasharray="5 4">
            <line x1="200" y1="160" x2="80" y2="55" />
            <line x1="200" y1="160" x2="200" y2="40" />
            <line x1="200" y1="160" x2="320" y2="55" />
            <line x1="200" y1="160" x2="345" y2="160" />
            <line x1="200" y1="160" x2="55" y2="160" />
            <line x1="200" y1="160" x2="90" y2="250" />
            <line x1="200" y1="160" x2="310" y2="250" />
          </g>
          {/* King wearing Queen's multi-spiked crown */}
          <path
            d="M 162,228 L 238,228 L 230,192 L 245,130 L 218,154 L 200,115 L 182,154 L 155,130 L 170,192 Z"
            fill="#F8F1E1"
            strokeWidth="2.4"
          />
          <path d="M 200,82 L 200,112 M 187,96 L 213,96" strokeWidth="3.2" />
          <path d="M 168,198 L 232,198 M 165,213 L 235,213" strokeWidth="1.8" />
        </g>
      )}

      {!['R005', 'R006', 'R007', 'R009'].includes(ruleId) && (
        <g stroke="#2B1F14" fill="none" strokeWidth="2.5">
          <circle cx="200" cy="150" r="56" fill="#F8F1E1" />
          <path d="M 175,150 L 225,150 M 200,125 L 200,175" />
        </g>
      )}
    </svg>
  );
};

export const RuleIllustration: React.FC<{ ruleId: string; className?: string }> = ({
  ruleId,
  className = 'w-full aspect-[4/3] rounded-lg overflow-hidden',
}) => {
  const [failedId, setFailedId] = useState<string | null>(null);
  const photo = PHOTO_MAP[ruleId];

  if (!photo || failedId === ruleId) {
    return (
      <div className={className}>
        <HandDrawnSvgFallback ruleId={ruleId} />
      </div>
    );
  }

  return (
    <div className={`${className} bg-[#EFE3C8]`}>
      <img
        key={ruleId}
        src={photo.src}
        alt={photo.alt}
        referrerPolicy="no-referrer"
        onError={() => setFailedId(ruleId)}
        className="w-full h-full object-cover"
      />
    </div>
  );
};
