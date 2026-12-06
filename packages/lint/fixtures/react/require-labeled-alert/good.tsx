export const Banner = ({ onDismiss }: { onDismiss: () => void }) => (
  <div role="alert" aria-label="Save error">
    <span>Something went wrong</span>
    <button type="button" onClick={onDismiss}>
      Dismiss
    </button>
  </div>
);
