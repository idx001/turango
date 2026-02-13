import { useEffect, useRef, useState } from "react";
import { cn } from "./utils/cn";

type User = {
  id: string;
  name: string;
  avatar: string;
  color: string;
  status: "online" | "offline";
  registeredAt: string;
  lastSeen: string;
};

type Message = {
  id: string;
  userId: string | null;
  userName: string;
  userAvatar: string;
  userColor: string;
  text: string;
  image: string | null;
  time: string;
  isAnonymous: boolean;
};

type FriendRequest = {
  id: string;
  fromId: string;
  toId: string;
  status: "pending" | "accepted" | "declined";
  createdAt: string;
};

type DirectMessage = {
  id: string;
  senderId: string;
  receiverId: string;
  text: string;
  image: string | null;
  audio: string | null;
  time: string;
};

type CallStatus = "idle" | "calling" | "ringing" | "inCall";

type IncomingCall = {
  fromId: string;
  toId: string;
  offer: RTCSessionDescriptionInit;
};

const avatars = ["👨", "👩", "🧑", "👴", "👵", "🧔", "👱", "👸", "🤴", "🦸", "🦹", "🧙"];
const colors = [
  "from-red-500 to-orange-500",
  "from-orange-500 to-yellow-500",
  "from-yellow-500 to-green-500",
  "from-green-500 to-cyan-500",
  "from-cyan-500 to-blue-500",
  "from-blue-500 to-purple-500",
  "from-purple-500 to-pink-500",
  "from-pink-500 to-red-500",
];

type ViewMode = "general" | "friends" | "dm";

function getGradientColor(name: string): string {
  const index = name.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0) % colors.length;
  return colors[index];
}

function generateId(): string {
  return Math.random().toString(36).substring(2) + Date.now().toString(36);
}

function getRandomAvatar(): string {
  return avatars[Math.floor(Math.random() * avatars.length)];
}

export function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [showAuth, setShowAuth] = useState<"login" | "register" | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [dmMessages, setDmMessages] = useState<DirectMessage[]>([]);
  const [activeView, setActiveView] = useState<ViewMode>("general");
  const [selectedDmUserId, setSelectedDmUserId] = useState<string | null>(null);
  const [newMessage, setNewMessage] = useState("");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedAudio, setSelectedAudio] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [callStatus, setCallStatus] = useState<CallStatus>("idle");
  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null);
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingIntervalRef = useRef<number | null>(null);
  const recordingCancelledRef = useRef(false);
  const broadcastRef = useRef<BroadcastChannel | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  // ========== ЗАГРУЗКА ДАННЫХ ПРИ СТАРТЕ ==========
  useEffect(() => {
    const savedUsers = localStorage.getItem("chat_users");
    const savedMessages = localStorage.getItem("chat_messages");
    const savedFriendRequests = localStorage.getItem("chat_friend_requests");
    const savedDmMessages = localStorage.getItem("chat_dm_messages");

    const initialUsers = savedUsers ? JSON.parse(savedUsers) : [];
    setUsers(initialUsers);
    setMessages(savedMessages ? JSON.parse(savedMessages) : []);
    setFriendRequests(savedFriendRequests ? JSON.parse(savedFriendRequests) : []);
    setDmMessages(savedDmMessages ? JSON.parse(savedDmMessages) : []);

    const savedSession = localStorage.getItem("chat_session");
    if (savedSession) {
      const sessionUser = JSON.parse(savedSession);
      const user = initialUsers.find((u: User) => u.id === sessionUser.id);
      if (user) {
        const updatedUsers = initialUsers.map((u: User) =>
          u.id === user.id ? { ...u, status: "online" as const, lastSeen: new Date().toISOString() } : u
        );
        setUsers(updatedUsers);
        localStorage.setItem("chat_users", JSON.stringify(updatedUsers));
        setCurrentUser({ ...user, status: "online", lastSeen: new Date().toISOString() });
      }
    }
  }, []);

  // ========== СОХРАНЕНИЕ ДАННЫХ ==========
  useEffect(() => {
    if (users.length > 0) {
      localStorage.setItem("chat_users", JSON.stringify(users));
    }
  }, [users]);

  useEffect(() => {
    localStorage.setItem("chat_messages", JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    localStorage.setItem("chat_friend_requests", JSON.stringify(friendRequests));
  }, [friendRequests]);

  useEffect(() => {
    localStorage.setItem("chat_dm_messages", JSON.stringify(dmMessages));
  }, [dmMessages]);

  // ========== СОХРАНЕНИЕ СЕССИИ ==========
  useEffect(() => {
    if (currentUser) {
      localStorage.setItem("chat_session", JSON.stringify(currentUser));
    } else {
      localStorage.removeItem("chat_session");
    }
  }, [currentUser]);

  // ========== ПРОКРУТКА К НОВЫМ СООБЩЕНИЯМ ==========
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, dmMessages, activeView, selectedDmUserId]);

  // ========== ВОСПРОИЗВЕДЕНИЕ УДАЛЕННОГО АУДИО ==========
  useEffect(() => {
    if (!remoteAudioRef.current) return;
    if (remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
    } else {
      remoteAudioRef.current.srcObject = null;
    }
  }, [remoteStream]);

  // ========== ОБНОВЛЕНИЕ ДАННЫХ В РЕАЛЬНОМ ВРЕМЕНИ ==========
  useEffect(() => {
    const interval = setInterval(() => {
      const savedMessages = localStorage.getItem("chat_messages");
      if (savedMessages) {
        setMessages(JSON.parse(savedMessages));
      } else {
        setMessages([]);
      }

      const savedUsers = localStorage.getItem("chat_users");
      if (savedUsers) {
        setUsers(JSON.parse(savedUsers));
      } else {
        setUsers([]);
      }

      const savedFriendRequests = localStorage.getItem("chat_friend_requests");
      if (savedFriendRequests) {
        setFriendRequests(JSON.parse(savedFriendRequests));
      } else {
        setFriendRequests([]);
      }

      const savedDmMessages = localStorage.getItem("chat_dm_messages");
      if (savedDmMessages) {
        const updatedDm = JSON.parse(savedDmMessages);
        setDmMessages(updatedDm);
      } else {
        setDmMessages([]);
      }
    }, 1000);

    const channel = new BroadcastChannel("chathub_sync");
    broadcastRef.current = channel;
    channel.onmessage = (event) => {
      const { type, payload } = event.data as { type: string; payload?: unknown };
      if (type === "messages") {
        setMessages(payload as Message[]);
      }
      if (type === "users") {
        setUsers(payload as User[]);
      }
      if (type === "friendRequests") {
        setFriendRequests(payload as FriendRequest[]);
      }
      if (type === "dmMessages") {
        setDmMessages(payload as DirectMessage[]);
      }
      if (type === "callOffer") {
        const callPayload = payload as IncomingCall;
        if (currentUser && callPayload.toId === currentUser.id && callPayload.fromId !== currentUser.id) {
          setIncomingCall(callPayload);
          setCallStatus("ringing");
          setSelectedDmUserId(callPayload.fromId);
          setActiveView("dm");
        }
      }
      if (type === "callAnswer") {
        const answer = payload as { answer: RTCSessionDescriptionInit; toId: string };
        if (currentUser && answer.toId === currentUser.id) {
          setCallStatus("inCall");
          peerConnection?.setRemoteDescription(new RTCSessionDescription(answer.answer));
        }
      }
      if (type === "callIce") {
        const ice = payload as { candidate: RTCIceCandidateInit; toId: string };
        if (currentUser && ice.toId === currentUser.id) {
          if (peerConnection) {
            peerConnection.addIceCandidate(new RTCIceCandidate(ice.candidate));
          } else {
            pendingCandidatesRef.current.push(ice.candidate);
          }
        }
      }
      if (type === "callEnd") {
        const callEndPayload = payload as { toId?: string };
        if (!callEndPayload?.toId || (currentUser && callEndPayload.toId === currentUser.id)) {
          endCallCleanup();
        }
      }
    };

    return () => {
      clearInterval(interval);
      channel.close();
    };
  }, [currentUser, peerConnection]);

  // ========== ОНЛАЙН/ОФФЛАЙН ПРИ УХОДЕ ==========
  useEffect(() => {
    if (!currentUser) return;

    const markStatus = (status: "online" | "offline") => {
      setUsers((prev) => {
              const updated = prev.map((u) =>
        u.id === currentUser.id ? { ...u, status, lastSeen: new Date().toISOString() } : u
      );
      localStorage.setItem("chat_users", JSON.stringify(updated));
      broadcastRef.current?.postMessage({ type: "users", payload: updated });
      return updated;
    });

      setCurrentUser((prev) => (prev ? { ...prev, status, lastSeen: new Date().toISOString() } : prev));
    };

    const handleBeforeUnload = () => markStatus("offline");
    const handlePageHide = () => markStatus("offline");
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        markStatus("offline");
      }
      if (document.visibilityState === "visible") {
        markStatus("online");
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [currentUser]);

  // ========== СБРОС ВВОДА ==========
  useEffect(() => {
    setNewMessage("");
    setSelectedImage(null);
    setSelectedAudio(null);
    setIsRecording(false);
    setRecordingTime(0);
    audioChunksRef.current = [];
    recordingCancelledRef.current = true;
    if (recordingIntervalRef.current) {
      window.clearInterval(recordingIntervalRef.current);
      recordingIntervalRef.current = null;
    }
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      mediaRecorder.stop();
      setMediaRecorder(null);
    }
  }, [activeView, selectedDmUserId]);

  // ========== ОБРАБОТЧИКИ ==========
  const handleRegister = () => {
    if (!username.trim() || !password.trim()) return;

    const storedUsers: User[] = JSON.parse(localStorage.getItem("chat_users") || "[]");
    if (storedUsers.find((u) => u.name.toLowerCase() === username.toLowerCase())) {
      alert("Пользователь с таким именем уже существует!");
      return;
    }

    const newUser: User = {
      id: generateId(),
      name: username.trim(),
      avatar: getRandomAvatar(),
      color: getGradientColor(username),
      status: "online",
      registeredAt: new Date().toLocaleDateString("ru-RU"),
      lastSeen: new Date().toISOString(),
    };

    const updatedUsers = [...storedUsers, newUser];
    setUsers(updatedUsers);
    setCurrentUser(newUser);
    setIsGuest(false);
    localStorage.setItem("chat_users", JSON.stringify(updatedUsers));
    broadcastRef.current?.postMessage({ type: "users", payload: updatedUsers });
    setShowAuth(null);
    setUsername("");
    setPassword("");
  };

  const handleLogin = () => {
    if (!username.trim() || !password.trim()) return;

    const storedUsers: User[] = JSON.parse(localStorage.getItem("chat_users") || "[]");
    const user = storedUsers.find((u) => u.name.toLowerCase() === username.toLowerCase());

    if (!user) {
      alert("Пользователь не найден! Сначала зарегистрируйтесь.");
      return;
    }

    const updatedUsers = storedUsers.map((u) =>
      u.id === user.id ? { ...u, status: "online" as const, lastSeen: new Date().toISOString() } : u
    );

    setUsers(updatedUsers);
    setCurrentUser({ ...user, status: "online", lastSeen: new Date().toISOString() });
    setIsGuest(false);
    localStorage.setItem("chat_users", JSON.stringify(updatedUsers));
    broadcastRef.current?.postMessage({ type: "users", payload: updatedUsers });
    setShowAuth(null);
    setUsername("");
    setPassword("");
  };

  const handleLogout = () => {
    endCall();
    if (currentUser) {
      const updatedUsers = users.map((u) =>
        u.id === currentUser.id ? { ...u, status: "offline" as const, lastSeen: new Date().toISOString() } : u
      );
      setUsers(updatedUsers);
      localStorage.setItem("chat_users", JSON.stringify(updatedUsers));
      broadcastRef.current?.postMessage({ type: "users", payload: updatedUsers });
    }
    setCurrentUser(null);
    setIsGuest(false);
    setActiveView("general");
    setSelectedDmUserId(null);
    localStorage.removeItem("chat_session");
  };

  const handleGuestEnter = () => {
    setIsGuest(true);
    setShowAuth(null);
  };

  const handleSendMessage = () => {
    if (!newMessage.trim() && !selectedImage && !selectedAudio) return;

    if (activeView === "dm") {
      if (!currentUser || !selectedDmUserId) return;
      const msg: DirectMessage = {
        id: generateId(),
        senderId: currentUser.id,
        receiverId: selectedDmUserId,
        text: newMessage.trim(),
        image: selectedImage,
        audio: selectedAudio,
        time: new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }),
      };
      const stored = JSON.parse(localStorage.getItem("chat_dm_messages") || "[]") as DirectMessage[];
      const newMessages = [...stored, msg];
      setDmMessages(newMessages);
      localStorage.setItem("chat_dm_messages", JSON.stringify(newMessages));
      broadcastRef.current?.postMessage({ type: "dmMessages", payload: newMessages });
    } else if (activeView === "general") {
      const isAnonymous = !currentUser;
      const msg: Message = {
        id: generateId(),
        userId: currentUser?.id || null,
        userName: currentUser?.name || "Гость",
        userAvatar: currentUser?.avatar || "🔒",
        userColor: currentUser?.color || "from-gray-500 to-gray-600",
        text: newMessage.trim(),
        image: selectedImage,
        time: new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }),
        isAnonymous,
      };
      const stored = JSON.parse(localStorage.getItem("chat_messages") || "[]") as Message[];
      const newMessages = [...stored, msg];
      setMessages(newMessages);
      localStorage.setItem("chat_messages", JSON.stringify(newMessages));
      broadcastRef.current?.postMessage({ type: "messages", payload: newMessages });
    }

    setNewMessage("");
    setSelectedImage(null);
    setSelectedAudio(null);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  useEffect(() => {
    return () => {
      if (recordingIntervalRef.current) {
        window.clearInterval(recordingIntervalRef.current);
      }
      if (mediaRecorder && mediaRecorder.state !== "inactive") {
        mediaRecorder.stop();
      }
    };
  }, [mediaRecorder]);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const startRecording = async () => {
    if (isRecording || activeView !== "dm") return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recordingCancelledRef.current = false;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        if (!recordingCancelledRef.current && audioChunksRef.current.length > 0) {
          const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
          const reader = new FileReader();
          reader.onloadend = () => {
            setSelectedAudio(reader.result as string);
          };
          reader.readAsDataURL(blob);
        }
        audioChunksRef.current = [];
      };

      recorder.start();
      setMediaRecorder(recorder);
      setIsRecording(true);
      setRecordingTime(0);

      if (recordingIntervalRef.current) {
        window.clearInterval(recordingIntervalRef.current);
      }
      recordingIntervalRef.current = window.setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
    } catch (error) {
      alert("Не удалось получить доступ к микрофону.");
    }
  };

  const stopRecording = () => {
    if (!mediaRecorder) return;
    mediaRecorder.stop();
    setMediaRecorder(null);
    setIsRecording(false);
    if (recordingIntervalRef.current) {
      window.clearInterval(recordingIntervalRef.current);
      recordingIntervalRef.current = null;
    }
  };

  const cancelRecording = () => {
    if (!mediaRecorder) return;
    recordingCancelledRef.current = true;
    mediaRecorder.stop();
    setMediaRecorder(null);
    setIsRecording(false);
    setRecordingTime(0);
    setSelectedAudio(null);
    if (recordingIntervalRef.current) {
      window.clearInterval(recordingIntervalRef.current);
      recordingIntervalRef.current = null;
    }
  };

  const formatRecordingTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const handleAddFriend = (targetId: string) => {
    if (!currentUser || targetId === currentUser.id) return;

    const stored = JSON.parse(localStorage.getItem("chat_friend_requests") || "[]") as FriendRequest[];
    const existing = stored.find(
      (req) =>
        (req.fromId === currentUser.id && req.toId === targetId && req.status !== "declined") ||
        (req.fromId === targetId && req.toId === currentUser.id && req.status !== "declined")
    );

    if (existing) return;

    const newRequest: FriendRequest = {
      id: generateId(),
      fromId: currentUser.id,
      toId: targetId,
      status: "pending",
      createdAt: new Date().toISOString(),
    };

    const updated = [...stored, newRequest];
    setFriendRequests(updated);
    localStorage.setItem("chat_friend_requests", JSON.stringify(updated));
    broadcastRef.current?.postMessage({ type: "friendRequests", payload: updated });
  };

  const handleAcceptFriend = (requestId: string) => {
    const stored = JSON.parse(localStorage.getItem("chat_friend_requests") || "[]") as FriendRequest[];
    const updated = stored.map((req) =>
      req.id === requestId ? { ...req, status: "accepted" as const } : req
    );
    setFriendRequests(updated);
    localStorage.setItem("chat_friend_requests", JSON.stringify(updated));
    broadcastRef.current?.postMessage({ type: "friendRequests", payload: updated });
  };

  const handleDeclineFriend = (requestId: string) => {
    const stored = JSON.parse(localStorage.getItem("chat_friend_requests") || "[]") as FriendRequest[];
    const updated = stored.map((req) =>
      req.id === requestId ? { ...req, status: "declined" as const } : req
    );
    setFriendRequests(updated);
    localStorage.setItem("chat_friend_requests", JSON.stringify(updated));
    broadcastRef.current?.postMessage({ type: "friendRequests", payload: updated });
  };

  const createPeerConnection = (targetId: string) => {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });

    pc.onicecandidate = (event) => {
      if (event.candidate && currentUser) {
        broadcastRef.current?.postMessage({
          type: "callIce",
          payload: {
            candidate: event.candidate.toJSON(),
            toId: targetId,
          },
        });
      }
    };

    pc.ontrack = (event) => {
      const stream = event.streams[0];
      if (stream) {
        setRemoteStream(stream);
      }
    };

    setPeerConnection(pc);
    return pc;
  };

  const endCallCleanup = () => {
    setCallStatus("idle");
    setIncomingCall(null);
    if (peerConnection) {
      peerConnection.onicecandidate = null;
      peerConnection.ontrack = null;
      peerConnection.close();
    }
    setPeerConnection(null);
    if (localStream) {
      localStream.getTracks().forEach((track) => track.stop());
    }
    setLocalStream(null);
    setRemoteStream(null);
    pendingCandidatesRef.current = [];
  };

  const startCall = async () => {
    if (!currentUser || !selectedDmUserId) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setLocalStream(stream);
      const pc = createPeerConnection(selectedDmUserId);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      setCallStatus("calling");

      broadcastRef.current?.postMessage({
        type: "callOffer",
        payload: {
          fromId: currentUser.id,
          toId: selectedDmUserId,
          offer,
        },
      });
    } catch (error) {
      alert("Не удалось получить доступ к микрофону.");
    }
  };

  const acceptCall = async () => {
    if (!incomingCall || !currentUser) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setLocalStream(stream);
      const pc = createPeerConnection(incomingCall.fromId);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      await pc.setRemoteDescription(new RTCSessionDescription(incomingCall.offer));

      for (const candidate of pendingCandidatesRef.current) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      }
      pendingCandidatesRef.current = [];

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      setCallStatus("inCall");
      setIncomingCall(null);

      broadcastRef.current?.postMessage({
        type: "callAnswer",
        payload: { answer, toId: incomingCall.fromId },
      });
    } catch (error) {
      alert("Не удалось принять звонок.");
    }
  };

  const declineCall = () => {
    if (incomingCall) {
      broadcastRef.current?.postMessage({
        type: "callEnd",
        payload: { toId: incomingCall.fromId },
      });
    }
    endCallCleanup();
  };

  const endCall = () => {
    if (selectedDmUserId && currentUser) {
      broadcastRef.current?.postMessage({
        type: "callEnd",
        payload: { toId: selectedDmUserId },
      });
    }
    endCallCleanup();
  };

  const handleOpenDm = (userId: string) => {
    setSelectedDmUserId(userId);
    setActiveView("dm");
    if (callStatus !== "idle") {
      setCallStatus("idle");
      setIncomingCall(null);
    }
  };

  const getRelationStatus = (targetId: string) => {
    const relation = friendRequests.find(
      (req) =>
        (req.fromId === currentUser?.id && req.toId === targetId && req.status !== "declined") ||
        (req.fromId === targetId && req.toId === currentUser?.id && req.status !== "declined")
    );

    if (!relation) return "none";
    if (relation.status === "accepted") return "friends";
    if (relation.status === "pending" && relation.fromId === currentUser?.id) return "pendingOutgoing";
    if (relation.status === "pending" && relation.toId === currentUser?.id) return "pendingIncoming";
    return "none";
  };

  const onlineUsers = users.filter((u) => u.status === "online");
  const offlineUsers = users.filter((u) => u.status === "offline");

  const acceptedRelations = friendRequests.filter(
    (req) => req.status === "accepted" && (req.fromId === currentUser?.id || req.toId === currentUser?.id)
  );

  const friendIds = acceptedRelations.map((req) => (req.fromId === currentUser?.id ? req.toId : req.fromId));
  const friends = users.filter((u) => friendIds.includes(u.id));

  const incomingRequests = friendRequests.filter(
    (req) => req.status === "pending" && req.toId === currentUser?.id
  );
  const outgoingRequests = friendRequests.filter(
    (req) => req.status === "pending" && req.fromId === currentUser?.id
  );

  const selectedDmUser = users.find((u) => u.id === selectedDmUserId) || null;

  const dmConversation = currentUser && selectedDmUserId
    ? dmMessages.filter(
        (msg) =>
          (msg.senderId === currentUser.id && msg.receiverId === selectedDmUserId) ||
          (msg.senderId === selectedDmUserId && msg.receiverId === currentUser.id)
      )
    : [];

  // Auth Screen
  if (!currentUser && !isGuest && showAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f0f]">
        <div className="w-full max-w-md rounded-lg bg-[#1a1a1a] p-8 shadow-2xl border border-[#333]">
          <div className="mb-6 text-center">
            <h1 className="mb-2 text-3xl font-bold text-white">💬 ChatHub</h1>
            <p className="text-[#888]">
              {showAuth === "register" ? "Создайте аккаунт" : "Войдите в свой аккаунт"}
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm text-[#888]">Имя пользователя</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Введите имя"
                className="w-full rounded-lg bg-[#2a2a2a] px-4 py-3 text-white placeholder-[#555] outline-none focus:ring-2 focus:ring-[#5865F2]"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm text-[#888]">Пароль</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Введите пароль"
                className="w-full rounded-lg bg-[#2a2a2a] px-4 py-3 text-white placeholder-[#555] outline-none focus:ring-2 focus:ring-[#5865F2]"
              />
            </div>

            <button
              onClick={showAuth === "register" ? handleRegister : handleLogin}
              className="w-full rounded-lg bg-[#5865F2] py-3 font-semibold text-white hover:bg-[#4752C4]"
            >
              {showAuth === "register" ? "Зарегистрироваться" : "Войти"}
            </button>
          </div>

          <div className="mt-6 text-center">
            {showAuth === "register" ? (
              <p className="text-[#888]">
                Уже есть аккаунт?{" "}
                <button
                  onClick={() => setShowAuth("login")}
                  className="text-[#5865F2] hover:underline"
                >
                  Войти
                </button>
              </p>
            ) : (
              <p className="text-[#888]">
                Нет аккаунта?{" "}
                <button
                  onClick={() => setShowAuth("register")}
                  className="text-[#5865F2] hover:underline"
                >
                  Зарегистрироваться
                </button>
              </p>
            )}
          </div>

          <div className="mt-6 border-t border-[#333] pt-6">
            <button
              onClick={() => {
                setShowAuth(null);
                setUsername("");
                setPassword("");
              }}
              className="w-full rounded-lg border border-[#333] py-2 text-[#888] hover:bg-[#2a2a2a]"
            >
              ← Назад
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Welcome Screen
  if (!currentUser && !isGuest && !showAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f0f]">
        <div className="w-full max-w-md rounded-lg bg-[#1a1a1a] p-8 shadow-2xl border border-[#333]">
          <div className="mb-8 text-center">
            <div className="mb-4 text-6xl">💬</div>
            <h1 className="mb-2 text-3xl font-bold text-white">Добро пожаловать в ChatHub!</h1>
            <p className="text-[#888]">Общайтесь с друзьями и новыми людьми</p>
          </div>

          <div className="space-y-3">
            <button
              onClick={() => setShowAuth("register")}
              className="w-full rounded-lg bg-[#5865F2] py-3 font-semibold text-white hover:bg-[#4752C4]"
            >
              📝 Зарегистрироваться
            </button>
            <button
              onClick={() => setShowAuth("login")}
              className="w-full rounded-lg bg-[#3a3a3a] py-3 font-semibold text-white hover:bg-[#4a4a4a]"
            >
              🔑 Войти
            </button>
          </div>

          <div className="mt-8 border-t border-[#333] pt-6">
            <div className="text-center">
              <p className="mb-3 text-[#888]">Или продолжите как гость</p>
              <button
                onClick={handleGuestEnter}
                className="w-full rounded-lg border border-[#333] py-2 text-[#888] hover:bg-[#2a2a2a]"
              >
                🔒 Анонимный вход
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-[#0f0f0f]">
      {/* Sidebar with Users */}
      <div className="w-72 bg-[#1a1a1a] border-r border-[#333] flex flex-col">
        <div className="p-4 border-b border-[#333]">
          <h2 className="text-lg font-bold text-white">💬 ChatHub</h2>
        </div>

        {currentUser && (
          <div className="border-b border-[#333] p-3 space-y-2">
            <button
              onClick={() => {
                setActiveView("general");
                setSelectedDmUserId(null);
              }}
              className={cn(
                "w-full rounded-lg px-3 py-2 text-left text-sm font-semibold",
                activeView === "general" ? "bg-[#5865F2] text-white" : "bg-[#222] text-[#bbb] hover:bg-[#2a2a2a]"
              )}
            >
              # Общий чат
            </button>
            <button
              onClick={() => {
                setActiveView("friends");
                setSelectedDmUserId(null);
              }}
              className={cn(
                "w-full rounded-lg px-3 py-2 text-left text-sm font-semibold",
                activeView === "friends" ? "bg-[#5865F2] text-white" : "bg-[#222] text-[#bbb] hover:bg-[#2a2a2a]"
              )}
            >
              👥 Друзья ({friends.length})
            </button>
          </div>
        )}

        {/* DM Quick List */}
        {currentUser && (
          <div className="border-b border-[#333] p-3">
            <h3 className="mb-2 text-xs font-bold uppercase text-[#666]">Личные сообщения</h3>
            {friends.length === 0 && (
              <p className="text-xs text-[#666]">Добавьте друзей для ЛС</p>
            )}
            <div className="space-y-2">
              {friends.map((friend) => (
                <button
                  key={friend.id}
                  onClick={() => handleOpenDm(friend.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm",
                    selectedDmUserId === friend.id && activeView === "dm"
                      ? "bg-[#2a2a2a] text-white"
                      : "text-[#ccc] hover:bg-[#242424]"
                  )}
                >
                  <span className={cn("flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br", friend.color)}>
                    {friend.avatar}
                  </span>
                  <span className="flex-1 truncate">{friend.name}</span>
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      friend.status === "online" ? "bg-green-500" : "bg-gray-500"
                    )}
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Online Users */}
        <div className="flex-1 overflow-y-auto p-2">
          <h3 className="mb-2 px-2 text-xs font-bold uppercase text-[#666]">
            Онлайн — {onlineUsers.length}
          </h3>
          {onlineUsers.map((user) => {
            const relation = getRelationStatus(user.id);
            return (
              <div
                key={user.id}
                className="flex items-center gap-3 rounded-lg p-2 hover:bg-[#252525]"
              >
                <div className="relative">
                  <div className={cn("flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br text-lg", user.color)}>
                    {user.avatar}
                  </div>
                  <div className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#1a1a1a] bg-green-500" />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-medium text-white">{user.name}</div>
                  <div className="text-xs text-[#666]">В сети</div>
                </div>
                {currentUser && user.id !== currentUser.id && (
                  <button
                    onClick={() =>
                      relation === "pendingIncoming" ? setActiveView("friends") : handleAddFriend(user.id)
                    }
                    className="rounded-lg bg-[#333] px-2 py-1 text-xs text-[#ccc] hover:bg-[#444]"
                  >
                    {relation === "friends"
                      ? "✓"
                      : relation === "pendingOutgoing"
                      ? "⏳"
                      : relation === "pendingIncoming"
                      ? "📩"
                      : "+"}
                  </button>
                )}
              </div>
            );
          })}

          <h3 className="mb-2 mt-4 px-2 text-xs font-bold uppercase text-[#666]">
            Офлайн — {offlineUsers.length}
          </h3>
          {offlineUsers.map((user) => {
            const relation = getRelationStatus(user.id);
            return (
              <div
                key={user.id}
                className="flex items-center gap-3 rounded-lg p-2 opacity-50 hover:bg-[#252525] hover:opacity-100"
              >
                <div className="relative">
                  <div className={cn("flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br text-lg", user.color)}>
                    {user.avatar}
                  </div>
                  <div className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#1a1a1a] bg-gray-500" />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-medium text-white">{user.name}</div>
                  <div className="text-xs text-[#666]">Был(а) {formatLastSeen(user.lastSeen)}</div>
                </div>
                {currentUser && user.id !== currentUser.id && (
                  <button
                    onClick={() =>
                      relation === "pendingIncoming" ? setActiveView("friends") : handleAddFriend(user.id)
                    }
                    className="rounded-lg bg-[#333] px-2 py-1 text-xs text-[#ccc] hover:bg-[#444]"
                  >
                    {relation === "friends"
                      ? "✓"
                      : relation === "pendingOutgoing"
                      ? "⏳"
                      : relation === "pendingIncoming"
                      ? "📩"
                      : "+"}
                  </button>
                )}
              </div>
            );
          })}

          {users.length === 0 && (
            <p className="p-4 text-center text-[#666]">Нет зарегистрированных пользователей</p>
          )}
        </div>

        {/* Current User Panel */}
        <div className="flex items-center gap-3 border-t border-[#333] bg-[#151515] p-3">
          {currentUser ? (
            <>
              <div className={cn("flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br text-xl", currentUser.color)}>
                {currentUser.avatar}
              </div>
              <div className="flex-1">
                <div className="font-semibold text-white">{currentUser.name}</div>
                <div className="text-xs text-green-500">● Онлайн</div>
              </div>
              <button
                onClick={handleLogout}
                className="rounded-lg bg-[#333] p-2 text-[#888] hover:bg-[#444] hover:text-white"
                title="Выйти"
              >
                🚪
              </button>
            </>
          ) : (
            <>
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-gray-500 to-gray-700 text-xl">
                🔒
              </div>
              <div className="flex-1">
                <div className="font-semibold text-white">Гость</div>
                <div className="text-xs text-[#888]">Анонимно</div>
              </div>
              <button
                onClick={() => setIsGuest(false)}
                className="rounded-lg bg-[#333] p-2 text-[#888] hover:bg-[#444] hover:text-white"
                title="Выйти"
              >
                🚪
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex flex-1 flex-col">
        <audio ref={remoteAudioRef} autoPlay className="hidden" />
        {/* Chat Header */}
        <div className="flex h-14 items-center justify-between border-b border-[#333] bg-[#151515] px-4">
          {activeView === "general" && (
            <div className="flex items-center gap-2">
              <span className="text-2xl text-[#666]">#</span>
              <span className="font-semibold text-white">general</span>
            </div>
          )}
          {activeView === "friends" && (
            <div className="flex items-center gap-2">
              <span className="text-xl">👥</span>
              <span className="font-semibold text-white">Друзья</span>
            </div>
          )}
          {activeView === "dm" && selectedDmUser && (
            <div className="flex items-center gap-2">
              <span className={cn("flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br", selectedDmUser.color)}>
                {selectedDmUser.avatar}
              </span>
              <div>
                <div className="font-semibold text-white">{selectedDmUser.name}</div>
                <div className="text-xs text-[#666]">
                  {selectedDmUser.status === "online" ? "Онлайн" : `Был(а) ${formatLastSeen(selectedDmUser.lastSeen)}`}
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            {activeView === "dm" && selectedDmUser && currentUser && (
              <>
                {callStatus === "ringing" && incomingCall && incomingCall.fromId === selectedDmUser.id && (
                  <div className="flex items-center gap-2 rounded-full bg-[#2a2a2a] px-3 py-1 text-xs text-yellow-300">
                    Входящий звонок
                    <button
                      onClick={acceptCall}
                      className="rounded-full bg-green-600 px-2 py-0.5 text-white"
                    >
                      Принять
                    </button>
                    <button
                      onClick={declineCall}
                      className="rounded-full bg-red-600 px-2 py-0.5 text-white"
                    >
                      Отклонить
                    </button>
                  </div>
                )}
                {callStatus === "inCall" && (
                  <div className="flex items-center gap-2 rounded-full bg-[#2a2a2a] px-3 py-1 text-xs text-green-300">
                    Идет звонок
                    <button
                      onClick={endCall}
                      className="rounded-full bg-red-600 px-2 py-0.5 text-white"
                    >
                      Завершить
                    </button>
                  </div>
                )}
                {callStatus === "calling" && (
                  <div className="flex items-center gap-2 rounded-full bg-[#2a2a2a] px-3 py-1 text-xs text-blue-300">
                    Вызов...
                    <button
                      onClick={endCall}
                      className="rounded-full bg-red-600 px-2 py-0.5 text-white"
                    >
                      Отмена
                    </button>
                  </div>
                )}
                {callStatus === "idle" && (
                  <button
                    onClick={startCall}
                    className="rounded-lg bg-[#333] px-3 py-2 text-xs text-[#ddd] hover:bg-[#444]"
                  >
                    📞 Позвонить
                  </button>
                )}
              </>
            )}
            <span className="text-sm text-[#666]">{users.length} пользователей</span>
          </div>
        </div>

        {/* Messages / Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {activeView === "general" && (
            <>
              <div className="mb-8 text-center">
                <div className="mb-4 text-6xl">💬</div>
                <h1 className="mb-2 text-3xl font-bold text-white">Добро пожаловать в чат!</h1>
                <p className="text-[#666]">Это начало беседы. Напишите что-нибудь!</p>
              </div>
              {messages.map((message) => (
                <div key={message.id} className="group mb-4 flex gap-3 hover:bg-[#1a1a1a] p-2 rounded-lg">
                  <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xl", message.userColor)}>
                    {message.userAvatar}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="font-semibold text-white">{message.userName}</span>
                      {message.isAnonymous && (
                        <span className="text-xs text-[#666]" title="Анонимный пользователь">
                          🔒
                        </span>
                      )}
                      <span className="text-xs text-[#555]">{message.time}</span>
                    </div>
                    {message.text && <p className="text-[#ccc] whitespace-pre-wrap">{message.text}</p>}
                    {message.image && (
                      <img src={message.image} alt="Загруженное изображение" className="mt-2 max-w-md rounded-lg" />
                    )}
                  </div>
                </div>
              ))}
            </>
          )}

          {activeView === "dm" && (
            <>
              <div className="mb-4 flex items-center justify-between rounded-lg border border-[#333] bg-[#1a1a1a] px-4 py-2 text-sm text-[#aaa]">
                <div className="flex items-center gap-2">
                  <span>🎧 Голосовой чат:</span>
                  <span className={cn(
                    "rounded-full px-2 py-0.5 text-xs",
                    callStatus === "idle"
                      ? "bg-[#222] text-[#888]"
                      : callStatus === "calling"
                      ? "bg-[#1f2a44] text-blue-300"
                      : callStatus === "ringing"
                      ? "bg-[#3a2f1f] text-yellow-300"
                      : "bg-[#1f3a2f] text-green-300"
                  )}>
                    {callStatus === "idle" && "Не в звонке"}
                    {callStatus === "calling" && "Вызов"}
                    {callStatus === "ringing" && "Входящий"}
                    {callStatus === "inCall" && "В звонке"}
                  </span>
                </div>
                {callStatus === "idle" && (
                  <button
                    onClick={startCall}
                    className="rounded-lg bg-[#333] px-3 py-1 text-xs text-[#ddd] hover:bg-[#444]"
                  >
                    📞 Позвонить
                  </button>
                )}
                {callStatus === "calling" && (
                  <button
                    onClick={endCall}
                    className="rounded-lg bg-red-600 px-3 py-1 text-xs text-white hover:bg-red-500"
                  >
                    Отмена
                  </button>
                )}
                {callStatus === "ringing" && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={acceptCall}
                      className="rounded-lg bg-green-600 px-3 py-1 text-xs text-white hover:bg-green-500"
                    >
                      Принять
                    </button>
                    <button
                      onClick={declineCall}
                      className="rounded-lg bg-red-600 px-3 py-1 text-xs text-white hover:bg-red-500"
                    >
                      Отклонить
                    </button>
                  </div>
                )}
                {callStatus === "inCall" && (
                  <button
                    onClick={endCall}
                    className="rounded-lg bg-red-600 px-3 py-1 text-xs text-white hover:bg-red-500"
                  >
                    Завершить
                  </button>
                )}
              </div>

              {dmConversation.length === 0 && (
                <div className="mb-8 text-center">
                  <div className="mb-4 text-5xl">📨</div>
                  <h1 className="mb-2 text-2xl font-bold text-white">Начните личный диалог</h1>
                  <p className="text-[#666]">Пишите напрямую без лишних глаз</p>
                </div>
              )}
              {dmConversation.map((message) => {
                const sender = message.senderId === currentUser?.id
                  ? currentUser
                  : users.find((u) => u.id === message.senderId);

                return (
                  <div key={message.id} className="group mb-4 flex gap-3 hover:bg-[#1a1a1a] p-2 rounded-lg">
                    <div
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xl",
                        sender?.color || "from-gray-500 to-gray-600"
                      )}
                    >
                      {sender?.avatar || "👤"}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className="font-semibold text-white">{sender?.name || "Пользователь"}</span>
                        <span className="text-xs text-[#555]">{message.time}</span>
                      </div>
                      {message.text && <p className="text-[#ccc] whitespace-pre-wrap">{message.text}</p>}
                      {message.image && (
                        <img src={message.image} alt="Загруженное изображение" className="mt-2 max-w-md rounded-lg" />
                      )}
                      {message.audio && (
                        <audio controls className="mt-2 w-full max-w-md">
                          <source src={message.audio} type="audio/webm" />
                          Ваш браузер не поддерживает аудио.
                        </audio>
                      )}
                    </div>
                  </div>
                );
              })}
            </>
          )}

          {activeView === "friends" && (
            <div className="space-y-6">
              <div>
                <h2 className="mb-3 text-lg font-semibold text-white">Ваши друзья</h2>
                {friends.length === 0 && <p className="text-[#666]">Пока нет друзей. Добавьте кого-нибудь слева.</p>}
                <div className="grid gap-3 md:grid-cols-2">
                  {friends.map((friend) => (
                    <div key={friend.id} className="flex items-center gap-3 rounded-lg border border-[#333] bg-[#1a1a1a] p-3">
                      <div className={cn("flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br text-lg", friend.color)}>
                        {friend.avatar}
                      </div>
                      <div className="flex-1">
                        <div className="font-semibold text-white">{friend.name}</div>
                        <div className="text-xs text-[#666]">
                          {friend.status === "online" ? "Онлайн" : `Был(а) ${formatLastSeen(friend.lastSeen)}`}
                        </div>
                      </div>
                      <button
                        onClick={() => handleOpenDm(friend.id)}
                        className="rounded-lg bg-[#5865F2] px-3 py-2 text-xs font-semibold text-white hover:bg-[#4752C4]"
                      >
                        ЛС
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="mb-3 text-lg font-semibold text-white">Запросы в друзья</h2>
                {incomingRequests.length === 0 && outgoingRequests.length === 0 && (
                  <p className="text-[#666]">Пока нет запросов</p>
                )}
                {incomingRequests.length > 0 && (
                  <div className="mb-4">
                    <h3 className="mb-2 text-sm font-semibold text-[#bbb]">Входящие</h3>
                    <div className="space-y-2">
                      {incomingRequests.map((req) => {
                        const sender = users.find((u) => u.id === req.fromId);
                        if (!sender) return null;
                        return (
                          <div key={req.id} className="flex items-center gap-3 rounded-lg border border-[#333] bg-[#1a1a1a] p-3">
                            <div className={cn("flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br text-lg", sender.color)}>
                              {sender.avatar}
                            </div>
                            <div className="flex-1">
                              <div className="font-semibold text-white">{sender.name}</div>
                              <div className="text-xs text-[#666]">Хочет добавить в друзья</div>
                            </div>
                            <div className="flex gap-2">
                              <button
                                onClick={() => handleAcceptFriend(req.id)}
                                className="rounded-lg bg-green-600 px-3 py-2 text-xs font-semibold text-white hover:bg-green-500"
                              >
                                Принять
                              </button>
                              <button
                                onClick={() => handleDeclineFriend(req.id)}
                                className="rounded-lg bg-[#333] px-3 py-2 text-xs text-[#ccc] hover:bg-[#444]"
                              >
                                Отклонить
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                {outgoingRequests.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-sm font-semibold text-[#bbb]">Отправленные</h3>
                    <div className="space-y-2">
                      {outgoingRequests.map((req) => {
                        const receiver = users.find((u) => u.id === req.toId);
                        if (!receiver) return null;
                        return (
                          <div key={req.id} className="flex items-center gap-3 rounded-lg border border-[#333] bg-[#1a1a1a] p-3">
                            <div className={cn("flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br text-lg", receiver.color)}>
                              {receiver.avatar}
                            </div>
                            <div className="flex-1">
                              <div className="font-semibold text-white">{receiver.name}</div>
                              <div className="text-xs text-[#666]">Ожидает подтверждения</div>
                            </div>
                            <span className="rounded-lg bg-[#333] px-2 py-1 text-xs text-[#bbb]">⏳</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Message Input */}
        <div className="p-4">
          <div className="flex items-center gap-2 rounded-lg bg-[#1a1a1a] p-2">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImageSelect}
              accept="image/*"
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg bg-[#333] p-2 text-[#888] hover:bg-[#444] hover:text-white"
              title="Отправить фото"
              disabled={activeView === "friends"}
            >
              📷
            </button>

            <button
              onClick={isRecording ? stopRecording : startRecording}
              className={cn(
                "rounded-lg p-2 text-[#888]",
                isRecording ? "bg-red-600 text-white hover:bg-red-500" : "bg-[#333] hover:bg-[#444] hover:text-white"
              )}
              title={isRecording ? "Остановить запись" : "Записать голосовое"}
              disabled={activeView !== "dm"}
            >
              {isRecording ? "⏹" : "🎙"}
            </button>

            {isRecording && (
              <div className="flex items-center gap-2 rounded-full bg-[#2a2a2a] px-3 py-1 text-xs text-red-400">
                ● {formatRecordingTime(recordingTime)}
                <button
                  onClick={cancelRecording}
                  className="rounded-full bg-red-500 px-2 py-0.5 text-white"
                >
                  отмена
                </button>
              </div>
            )}

            {selectedImage && (
              <div className="relative">
                <img src={selectedImage} alt="Preview" className="h-10 w-10 rounded object-cover" />
                <button
                  onClick={() => setSelectedImage(null)}
                  className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-xs text-white"
                >
                  ×
                </button>
              </div>
            )}

            {selectedAudio && (
              <div className="relative flex items-center gap-2 rounded-lg bg-[#222] px-2 py-1">
                <span className="text-xs text-[#bbb]">🎧 Голосовое готово</span>
                <button
                  onClick={() => setSelectedAudio(null)}
                  className="flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-xs text-white"
                >
                  ×
                </button>
              </div>
            )}

            <input
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder={
                activeView === "friends"
                  ? "Откройте диалог или общий чат"
                  : activeView === "dm" && selectedDmUser
                  ? `Сообщение для ${selectedDmUser.name}`
                  : currentUser
                  ? `Сообщение от ${currentUser.name}`
                  : "Напишите как гость или войдите..."
              }
              className="flex-1 bg-transparent px-3 py-2 text-white placeholder-[#555] outline-none"
              disabled={activeView === "friends"}
            />

            <button
              onClick={handleSendMessage}
              disabled={activeView === "friends" || (!newMessage.trim() && !selectedImage && !selectedAudio)}
              className="rounded-lg bg-[#5865F2] px-4 py-2 font-semibold text-white hover:bg-[#4752C4] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Отправить
            </button>
          </div>

          {!currentUser && isGuest && (
            <p className="mt-2 text-center text-sm text-[#555]">
              🔒 Вы отправляете сообщения как гость.{" "}
              <button onClick={() => setShowAuth("register")} className="text-[#5865F2] hover:underline">
                Зарегистрируйтесь
              </button>{" "}
              чтобы общаться от своего имени!
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function formatLastSeen(isoString: string): string {
  if (!isoString) return "неизвестно";

  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return "только что";
  if (diffMins < 60) return `${diffMins} мин. назад`;
  if (diffHours < 24) return `${diffHours} ч. назад`;
  if (diffDays < 7) return `${diffDays} дн. назад`;

  return date.toLocaleDateString("ru-RU");
}
