import React, { useEffect } from 'react';
import type {
    BoardElement,
    FlowCardElement,
    StepBadgeElement,
} from '../types/board';
import { ChevronLeft, ChevronRight, X, Play, Pause } from 'lucide-react';

interface PresentationBarProps {
    currentStepIndex: number;
    totalSteps: number;
    currentStepElement: BoardElement | null;
    onNext: () => void;
    onPrev: () => void;
    onClose: () => void;
}

export const PresentationBar: React.FC<PresentationBarProps> = ({
    currentStepIndex,
    totalSteps,
    currentStepElement,
    onNext,
    onPrev,
    onClose,
}) => {
    const [isPlaying, setIsPlaying] = React.useState(false);

    useEffect(() => {
        let timer: ReturnType<typeof setInterval>;
        if (isPlaying) {
            timer = setInterval(() => {
                if (currentStepIndex < totalSteps - 1) {
                    onNext();
                } else {
                    setIsPlaying(false);
                }
            }, 3500);
        }
        return () => clearInterval(timer);
    }, [isPlaying, currentStepIndex, totalSteps, onNext]);

    const getStepTitle = () => {
        if (!currentStepElement) return `Step ${currentStepIndex + 1}`;
        if (currentStepElement.type === 'card') {
            return (currentStepElement as FlowCardElement).title;
        }
        if (currentStepElement.type === 'step') {
            const step = currentStepElement as StepBadgeElement;
            return step.label || `Step ${step.stepNumber}`;
        }
        return `Step ${currentStepIndex + 1}`;
    };

    return (
        <div className="presentation-floating-bar">
            <div className="pres-left">
                <span className="pres-tag">WALKTHROUGH</span>
                <div className="pres-step-indicator">
                    <span className="step-num">
                        Step {currentStepIndex + 1}
                    </span>
                    <span className="step-total">of {totalSteps}</span>
                </div>
                <div className="pres-title">{getStepTitle()}</div>
            </div>

            <div className="pres-controls">
                <button
                    type="button"
                    className="pres-btn"
                    onClick={onPrev}
                    disabled={currentStepIndex === 0}
                    title="Previous Step"
                >
                    <ChevronLeft size={18} />
                </button>

                <button
                    type="button"
                    className="pres-btn play-pause-btn"
                    onClick={() => setIsPlaying(!isPlaying)}
                    title={
                        isPlaying ? 'Pause auto walkthrough' : 'Auto play flow'
                    }
                >
                    {isPlaying ? <Pause size={17} /> : <Play size={17} />}
                </button>

                <button
                    type="button"
                    className="pres-btn"
                    onClick={onNext}
                    disabled={currentStepIndex >= totalSteps - 1}
                    title="Next Step"
                >
                    <ChevronRight size={18} />
                </button>
            </div>

            <button
                type="button"
                className="pres-btn close-pres"
                onClick={onClose}
                title="Exit walkthrough"
            >
                <X size={18} />
            </button>
        </div>
    );
};
