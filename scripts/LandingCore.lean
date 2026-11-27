theorem add_zero_id (n : Nat) : n + 0 = n := by
  rfl

theorem apply_rule (P Q : Prop) (h : P → Q) (hp : P) : Q := by
  exact h hp

theorem flip_eq (h : a = b) : b = a := by
  rw [h]

example (P : Prop) (hp : P) : P := by
  exact hp

example : 2 + 2 = 4 := by
  rfl

example (P Q : Prop) : P → Q → P := by
  intro hp _ ; exact hp

example (P Q : Prop) : P ∧ Q → Q ∧ P := by
  intro h; exact ⟨h.2, h.1⟩

example (x : Nat) (h : x + 1 = 5) : x = 4 := by
  omega

example : ∀ n : Nat, 0 + n = n := by
  intro n; induction n with | zero => rfl | succ n ih => rw [Nat.add_succ, ih]

-- u0-l2-e5
theorem next_goal (n : Nat) (h : n = 3) : n + 1 = 4 := by
  -- right after `:= by`
  guard_target = n + 1 = 4
  sorry

-- u0-l3-e3
example  : 1 + 1 = 2 := by
  rfl

-- u1-l3-e3
example (n : Nat) : n + 0 = n := by
  rfl

-- u2-l1-e1
example (P Q : Prop) : P → Q := by
  intro hp
  guard_target = Q
  sorry

-- u2-l2-e1
example (P : Prop) (Q : Prop) (hp : P) (hpq : P → Q) : Q := by
  apply hpq
  guard_target = P
  sorry

-- u2-l3-e1
example (P : Prop) (Q : Prop) (R : Prop) (hp : P) (hpq : P → Q) : R := by
  have hq : Q := hpq hp
  guard_target = R
  sorry

-- u3-l1-e1
example (hp : P) (hq : Q) : P ∧ Q := by
  constructor
  · guard_target = P
    sorry
  · guard_target = Q
    sorry

-- u3-l3-e1
example (P : Prop) : ¬ P := by
  intro hp
  guard_target = False
  sorry

-- u4-l1-e1
example (h1 : a = b) (h2 : b = c) : a = c := by
  rw [h1]
  guard_target = b = c
  sorry

-- u4-l1-e5
example (f : Nat → Nat) (h : a = b) : f b = f a := by
  rw [← h]

-- u5-l1-e1
example  : ∀ n : Nat, n + 0 = n := by
  intro n
  guard_target = n + 0 = n
  sorry

-- u5-l2-e2
example (n : Nat) (ih : 0 + n = n) : 0 + (n + 1) = n + 1 := by
  rw [Nat.add_succ]
  guard_target = (0 + n).succ = n + 1
  sorry

-- u5-l3-e1
example (n : Nat) : 0 + n = n := by
  induction n with
  | zero =>
    guard_target = 0 + 0 = 0
    sorry
  | succ n ih =>
    guard_target = 0 + (n + 1) = n + 1
    sorry
